import { randomBytes } from 'crypto';
import { MovementType, TransferStatus, UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors';
import { postMovement } from '../ledger/ledger.service';

export interface Actor {
  id: string;
  companyId: string;
  role: UserRole;
  siteIds: string[];
}

export interface DispatchInput {
  fromSiteId: string;
  toSiteId: string;
  vehicleNo?: string;
  driverName?: string;
  lines: { productVariantId: string; quantity: number }[];
}

export interface ReceiveInput {
  lines?: { lineId: string; quantityReceived: number; reason?: string }[];
  managerNote?: string;
}

const SHORTFALL_NOTE_LIMIT = 0.02; // BRD rule 5: more than 2% needs a manager's note
const TX_OPTIONS = { maxWait: 20000, timeout: 20000 };

function canActAt(actor: Actor, siteId: string): boolean {
  return actor.role === UserRole.ADMINISTRATOR || actor.siteIds.includes(siteId);
}

function newTransferNo(): string {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `TR-${day}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

/**
 * Dispatch (step 1). Takes the earliest-expiry usable batches first (R28),
 * skips expired (R29) and blocked batches, and writes one TRANSFER_OUT per batch.
 * Everything happens in one transaction, so a failure leaves nothing behind.
 */
export async function dispatchTransfer(actor: Actor, input: DispatchInput) {
  if (input.fromSiteId === input.toSiteId) {
    throw new BadRequestError('From and to sites must be different');
  }
  if (!canActAt(actor, input.fromSiteId)) {
    throw new ForbiddenError('You can only dispatch from your own site(s)');
  }

  const wanted = new Map<string, number>();
  for (const l of input.lines) {
    wanted.set(l.productVariantId, (wanted.get(l.productVariantId) ?? 0) + l.quantity);
  }

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  return prisma.$transaction(async (tx) => {
    const sites = await tx.site.findMany({
      where: { companyId: actor.companyId, isActive: true, id: { in: [input.fromSiteId, input.toSiteId] } },
      select: { id: true },
    });
    if (sites.length !== 2) throw new NotFoundError('Site not found');

    const transfer = await tx.transfer.create({
      data: {
        companyId: actor.companyId,
        transferNo: newTransferNo(),
        fromSiteId: input.fromSiteId,
        toSiteId: input.toSiteId,
        status: TransferStatus.DISPATCHED,
        vehicleNo: input.vehicleNo ?? null,
        driverName: input.driverName ?? null,
        dispatchedById: actor.id,
        dispatchedAt: new Date(),
      },
    });

    for (const [variantId, requested] of Array.from(wanted.entries())) {
      const variant = await tx.productVariant.findFirst({
        where: { id: variantId, companyId: actor.companyId, isActive: true },
        select: { id: true },
      });
      if (!variant) throw new NotFoundError('Item pack not found');

      const batches = await tx.batch.findMany({
        where: {
          companyId: actor.companyId,
          productVariantId: variantId,
          blockedAt: null,
          expiryDate: { gte: today },
        },
        orderBy: [{ expiryDate: 'asc' }, { receivedAt: 'asc' }],
        select: { id: true },
      });
      const balances = await tx.stockMovement.groupBy({
        by: ['batchId'],
        where: {
          companyId: actor.companyId,
          siteId: input.fromSiteId,
          batchId: { in: batches.map((b) => b.id) },
        },
        _sum: { quantity: true },
      });
      const onHand = new Map<string, number>(
        balances.map((b) => [b.batchId, b._sum.quantity ?? 0] as [string, number]),
      );

      let remaining = requested;
      for (const b of batches) {
        if (remaining === 0) break;
        const take = Math.min(remaining, onHand.get(b.id) ?? 0);
        if (take <= 0) continue;

        await postMovement(
          {
            companyId: actor.companyId,
            actorId: actor.id,
            siteId: input.fromSiteId,
            batchId: b.id,
            type: MovementType.TRANSFER_OUT,
            quantity: -take,
            referenceType: 'TRANSFER',
            referenceId: transfer.id,
          },
          tx,
        );
        await tx.transferLine.create({
          data: {
            companyId: actor.companyId,
            transferId: transfer.id,
            productVariantId: variantId,
            batchId: b.id,
            qtySent: take,
          },
        });
        remaining -= take;
      }

      if (remaining > 0) {
        throw new ConflictError('Not enough usable stock', {
          productVariantId: variantId,
          requested,
          available: requested - remaining,
        });
      }
    }

    return tx.transfer.findUniqueOrThrow({ where: { id: transfer.id }, include: { lines: true } });
  }, TX_OPTIONS);
}

/**
 * Receive (step 2). Only a DISPATCHED transfer can be received, and only once.
 * The conditional update means two parallel receives cannot both succeed.
 */
export async function receiveTransfer(actor: Actor, transferId: string, input: ReceiveInput) {
  return prisma.$transaction(async (tx) => {
    const transfer = await tx.transfer.findFirst({
      where: { id: transferId, companyId: actor.companyId },
      include: { lines: true },
    });
    if (!transfer) throw new NotFoundError('Transfer not found');
    if (!canActAt(actor, transfer.toSiteId)) {
      throw new ForbiddenError('You can only receive at your own site(s)');
    }
    if (transfer.status === TransferStatus.RECEIVED) {
      throw new ConflictError('This transfer has already been received');
    }
    if (transfer.status !== TransferStatus.DISPATCHED) {
      throw new ConflictError('This transfer has not been dispatched');
    }

    const given = new Map((input.lines ?? []).map((l) => [l.lineId, l] as const));
    for (const lineId of Array.from(given.keys())) {
      if (!transfer.lines.some((l) => l.id === lineId)) {
        throw new BadRequestError('Line does not belong to this transfer', { lineId });
      }
    }

    let totalSent = 0;
    let totalShort = 0;
    const plan = transfer.lines.map((line) => {
      const entry = given.get(line.id);
      const received = entry ? entry.quantityReceived : line.qtySent;
      if (received < 0 || received > line.qtySent) {
        throw new BadRequestError('Quantity received cannot be more than quantity sent', {
          lineId: line.id,
          sent: line.qtySent,
        });
      }
      const short = line.qtySent - received;
      if (short > 0 && !entry?.reason?.trim()) {
        throw new BadRequestError('A reason is required for a shortfall', { lineId: line.id });
      }
      totalSent += line.qtySent;
      totalShort += short;
      return { line, received, reason: entry?.reason?.trim() ?? null };
    });

    const note = input.managerNote?.trim() || null;
    if (totalShort > totalSent * SHORTFALL_NOTE_LIMIT && !note) {
      throw new BadRequestError('A shortfall of more than 2% needs a note from the store manager', {
        sent: totalSent,
        short: totalShort,
      });
    }

    const claimed = await tx.transfer.updateMany({
      where: { id: transfer.id, companyId: actor.companyId, status: TransferStatus.DISPATCHED },
      data: {
        status: TransferStatus.RECEIVED,
        receivedById: actor.id,
        receivedAt: new Date(),
        managerNote: note,
      },
    });
    if (claimed.count !== 1) throw new ConflictError('This transfer has already been received');

    for (const p of plan) {
      if (p.received > 0) {
        await postMovement(
          {
            companyId: actor.companyId,
            actorId: actor.id,
            siteId: transfer.toSiteId,
            batchId: p.line.batchId,
            type: MovementType.TRANSFER_IN,
            quantity: p.received,
            referenceType: 'TRANSFER',
            referenceId: transfer.id,
          },
          tx,
        );
      }
      await tx.transferLine.update({
        where: { id: p.line.id },
        data: { qtyReceived: p.received, shortfallReason: p.reason },
      });
    }

    return tx.transfer.findUniqueOrThrow({ where: { id: transfer.id }, include: { lines: true } });
  }, TX_OPTIONS);
}

export async function getTransfer(companyId: string, transferId: string) {
  const transfer = await prisma.transfer.findFirst({
    where: { id: transferId, companyId },
    include: { lines: true },
  });
  if (!transfer) throw new NotFoundError('Transfer not found');
  return transfer;
}

/** Stock on the van: dispatched but not yet received (BRD R19). */
export async function getInTransit(companyId: string, productId: string) {
  const lines = await prisma.transferLine.findMany({
    where: {
      companyId,
      productVariant: { productId },
      transfer: { status: TransferStatus.DISPATCHED },
    },
    include: {
      transfer: { select: { id: true, transferNo: true, fromSiteId: true, toSiteId: true, dispatchedAt: true } },
      batch: { select: { batchNo: true, expiryDate: true, blockedAt: true, blockReason: true } },
    },
    orderBy: { batch: { expiryDate: 'asc' } },
  });
  return lines.map((l) => ({
    transferId: l.transfer.id,
    transferNo: l.transfer.transferNo,
    fromSiteId: l.transfer.fromSiteId,
    toSiteId: l.transfer.toSiteId,
    dispatchedAt: l.transfer.dispatchedAt,
    batchId: l.batchId,
    batchNo: l.batch.batchNo,
    recalled: Boolean(l.batch.blockedAt),
    blockReason: l.batch.blockReason ?? null,
    expiryDate: l.batch.expiryDate,
    productVariantId: l.productVariantId,
    quantity: l.qtySent,
  }));
}
