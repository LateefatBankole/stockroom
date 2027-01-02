import { MovementType, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { emitStockUpdated } from '../../lib/socket';
import { BadRequestError, ConflictError, NotFoundError } from '../../lib/errors';

export interface PostMovementInput {
  companyId: string;
  actorId: string;
  siteId: string;
  batchId: string;
  type: MovementType;
  quantity: number; // signed, in the smallest unit (BRD rule 1)
  reason?: string;
  referenceType?: string;
  referenceId?: string;
  reversesId?: string;
}

const REASON_REQUIRED: MovementType[] = [MovementType.ADJUSTMENT, MovementType.REVERSAL];

// A recalled or blocked batch cannot leave a site. Receiving, returning and adjusting stay allowed.
const STOPPED_WHEN_BLOCKED: MovementType[] = [MovementType.ISSUE, MovementType.TRANSFER_OUT];

// Direction rules. ADJUSTMENT and REVERSAL may go either way (a reversal must
// exactly cancel its original, which is checked below).
const MUST_INCREASE: MovementType[] = [
  MovementType.OPENING,
  MovementType.RECEIPT,
  MovementType.TRANSFER_IN,
];
const MUST_REDUCE: MovementType[] = [
  MovementType.ISSUE,
  MovementType.TRANSFER_OUT,
  MovementType.RETURN, // a confirmed return to a supplier reduces stock (R37)
];

/**
 * The only way stock changes. Appends one immutable row (R9, R10).
 * A per-site-and-batch lock makes parallel postings queue up (R13),
 * and the balance check stops stock going below zero (R11).
 */
export async function postMovement(
  input: PostMovementInput,
  existingTx?: Prisma.TransactionClient,
) {
  if (!Number.isInteger(input.quantity) || input.quantity === 0) {
    throw new BadRequestError('Quantity must be a non-zero whole number');
  }
  if (MUST_INCREASE.includes(input.type) && input.quantity < 0) {
    throw new BadRequestError(`${input.type} must increase stock (use a positive quantity)`);
  }
  if (MUST_REDUCE.includes(input.type) && input.quantity > 0) {
    throw new BadRequestError(`${input.type} must reduce stock (use a negative quantity)`);
  }
  if (REASON_REQUIRED.includes(input.type) && !input.reason?.trim()) {
    throw new BadRequestError('A reason is required for this movement type');
  }

  const run = async (tx: Prisma.TransactionClient) => {
      const site = await tx.site.findFirst({
        where: { id: input.siteId, companyId: input.companyId, isActive: true },
        select: { id: true },
      });
      if (!site) throw new NotFoundError('Site not found');

      const batch = await tx.batch.findFirst({
        where: { id: input.batchId, companyId: input.companyId },
        select: { id: true, productVariantId: true, blockedAt: true },
      });
      if (!batch) throw new NotFoundError('Batch not found');
      if (batch.blockedAt && STOPPED_WHEN_BLOCKED.includes(input.type)) {
        throw new ConflictError('This batch is recalled or blocked', { batchId: input.batchId });
      }

      if (input.reversesId) {
        const original = await tx.stockMovement.findFirst({
          where: {
            id: input.reversesId,
            companyId: input.companyId,
            siteId: input.siteId,
            batchId: input.batchId,
          },
          select: { quantity: true },
        });
        if (!original) throw new NotFoundError('Movement to reverse not found');
        if (input.quantity !== -original.quantity) {
          throw new BadRequestError('A reversal must exactly cancel the original quantity');
        }
      }

      const lockKey = `${input.companyId}:${input.siteId}:${input.batchId}`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

      const sum = await tx.stockMovement.aggregate({
        where: { companyId: input.companyId, siteId: input.siteId, batchId: input.batchId },
        _sum: { quantity: true },
      });
      const onHand = sum._sum.quantity ?? 0;
      if (onHand + input.quantity < 0) {
        throw new ConflictError('Stock cannot go below zero', {
          available: onHand,
          requested: input.quantity,
        });
      }

      const movement = await tx.stockMovement.create({
        data: {
          companyId: input.companyId,
          siteId: input.siteId,
          productVariantId: batch.productVariantId,
          batchId: input.batchId,
          type: input.type,
          quantity: input.quantity,
          reason: input.reason?.trim() || null,
          referenceType: input.referenceType ?? null,
          referenceId: input.referenceId ?? null,
          reversesId: input.reversesId ?? null,
          actorId: input.actorId,
        },
      });
      emitStockUpdated(input.companyId, {
        siteId: input.siteId,
        productVariantId: batch.productVariantId,
        batchId: input.batchId,
        type: input.type,
        quantity: input.quantity,
      });
      return movement;
  };

  // Inside a caller's transaction (transfers), or in one of its own.
  return existingTx ? run(existingTx) : prisma.$transaction(run, { maxWait: 20000, timeout: 20000 });
}

/** Stock on hand for one item, by site and batch, earliest expiry first. */
export async function getStockByProduct(companyId: string, productId: string) {
  const product = await prisma.product.findFirst({
    where: { id: productId, companyId },
    select: { id: true },
  });
  if (!product) throw new NotFoundError('Item not found');

  const allRows = await prisma.stockMovement.groupBy({
    by: ['siteId', 'batchId'],
    where: { companyId, productVariant: { productId } },
    _sum: { quantity: true },
  });
  // A batch that has been fully issued is not on the shelf, so leave it out.
  const rows = allRows.filter((r) => (r._sum.quantity ?? 0) > 0);

  const batches = await prisma.batch.findMany({
    where: { companyId, id: { in: rows.map((r) => r.batchId) } },
    select: { id: true, batchNo: true, expiryDate: true, productVariantId: true },
  });
  const sites = await prisma.site.findMany({
    where: { companyId, id: { in: rows.map((r) => r.siteId) } },
    select: { id: true, code: true, name: true },
  });
  const batchById = new Map(batches.map((b) => [b.id, b]));
  const siteById = new Map(sites.map((s) => [s.id, s]));

  const stock = rows
    .map((r) => {
      const b = batchById.get(r.batchId)!;
      const s = siteById.get(r.siteId)!;
      return {
        siteId: s.id,
        siteCode: s.code,
        siteName: s.name,
        batchId: b.id,
        batchNo: b.batchNo,
        expiryDate: b.expiryDate,
        productVariantId: b.productVariantId,
        onHand: r._sum.quantity ?? 0,
      };
    })
    .sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime());

  // In-transit stock is added when Transfers are built (R19).
  return { productId, stock };
}
