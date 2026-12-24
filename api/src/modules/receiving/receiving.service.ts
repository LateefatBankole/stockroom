import { MovementType, PurchaseOrderStatus, RecallStatus, UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors';
import { postMovement } from '../ledger/ledger.service';

export interface ReceivingActor {
  id: string;
  companyId: string;
  role: UserRole;
  siteIds: string[];
}

/**
 * Parses expiry dates per BRD Rule 2:
 * - "YYYY-MM" -> last day of that month (UTC)
 * - "MM/YY"   -> last day of that month (20YY, UTC)
 * - Full ISO / YYYY-MM-DD date -> parsed as UTC date
 */
export function parseExpiryDate(raw: string): Date {
  const value = raw.trim();

  const ymMatch = /^(\d{4})-(\d{2})$/.exec(value);
  if (ymMatch) {
    const year = Number(ymMatch[1]);
    const month = Number(ymMatch[2]);
    if (month < 1 || month > 12) throw new BadRequestError(`Invalid expiry month: ${raw}`);
    return new Date(Date.UTC(year, month, 0));
  }

  const mmyyMatch = /^(\d{2})\/(\d{2})$/.exec(value);
  if (mmyyMatch) {
    const month = Number(mmyyMatch[1]);
    const year = 2000 + Number(mmyyMatch[2]);
    if (month < 1 || month > 12) throw new BadRequestError(`Invalid expiry month: ${raw}`);
    return new Date(Date.UTC(year, month, 0));
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestError(`Invalid expiryDate: ${raw}`);
  }
  return parsed;
}

function assertSiteAccess(actor: ReceivingActor, siteId: string) {
  if (actor.role !== UserRole.ADMINISTRATOR && !actor.siteIds.includes(siteId)) {
    throw new ForbiddenError('You can only perform actions at your assigned site(s)');
  }
}

export async function createSupplier(
  companyId: string,
  input: {
    code: string;
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    gstin?: string;
    nearExpiryReturnDays?: number;
  },
) {
  const existing = await prisma.supplier.findFirst({
    where: { companyId, code: input.code },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError(`Supplier code '${input.code}' already exists`);
  }

  return prisma.supplier.create({
    data: {
      companyId,
      code: input.code,
      name: input.name,
      address: input.address ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      gstin: input.gstin ?? null,
      nearExpiryReturnDays: input.nearExpiryReturnDays ?? 60,
    },
  });
}

export async function listSuppliers(companyId: string) {
  return prisma.supplier.findMany({
    where: { companyId, isActive: true },
    orderBy: { name: 'asc' },
  });
}

export async function createPurchaseOrder(
  actor: ReceivingActor,
  input: {
    supplierId: string;
    siteId: string;
    notes?: string;
    lines: Array<{ productVariantId: string; orderedQty: number; unitCostPerPack?: number }>;
  },
) {
  assertSiteAccess(actor, input.siteId);

  const [supplier, site] = await Promise.all([
    prisma.supplier.findFirst({
      where: { id: input.supplierId, companyId: actor.companyId, isActive: true },
      select: { id: true },
    }),
    prisma.site.findFirst({
      where: { id: input.siteId, companyId: actor.companyId, isActive: true },
      select: { id: true },
    }),
  ]);
  if (!supplier) throw new NotFoundError('Supplier not found');
  if (!site) throw new NotFoundError('Site not found');

  const variantIds = [...new Set(input.lines.map((l) => l.productVariantId))];
  const variants = await prisma.productVariant.findMany({
    where: { companyId: actor.companyId, id: { in: variantIds }, isActive: true },
    select: { id: true, defaultCostPerPack: true },
  });
  if (variants.length !== variantIds.length) {
    throw new NotFoundError('One or more product variants not found');
  }
  const variantById = new Map(variants.map((v) => [v.id, v]));

  const poNumber = `PO-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  return prisma.purchaseOrder.create({
    data: {
      companyId: actor.companyId,
      poNumber,
      supplierId: supplier.id,
      siteId: site.id,
      status: PurchaseOrderStatus.OPEN,
      notes: input.notes ?? null,
      createdById: actor.id,
      lines: {
        create: input.lines.map((line) => ({
          companyId: actor.companyId,
          productVariantId: line.productVariantId,
          orderedQty: line.orderedQty,
          unitCostPerPack:
            line.unitCostPerPack ?? variantById.get(line.productVariantId)?.defaultCostPerPack ?? null,
        })),
      },
    },
    include: { lines: true, supplier: true, site: true },
  });
}

export async function listPurchaseOrders(companyId: string) {
  const pos = await prisma.purchaseOrder.findMany({
    where: { companyId },
    include: { supplier: true, site: true, lines: true },
    orderBy: { createdAt: 'desc' },
  });
  return pos.map((po) => ({
    ...po,
    lines: po.lines.map((l) => ({ ...l, openQty: l.orderedQty - l.receivedQty })),
  }));
}

export async function getPurchaseOrder(companyId: string, id: string) {
  const po = await prisma.purchaseOrder.findFirst({
    where: { id, companyId },
    include: {
      supplier: true,
      site: true,
      lines: { include: { productVariant: true } },
      receipts: { include: { lines: true } },
    },
  });
  if (!po) throw new NotFoundError('Purchase order not found');
  return {
    ...po,
    lines: po.lines.map((l) => ({ ...l, openQty: l.orderedQty - l.receivedQty })),
  };
}

/**
 * Receive stock against a Purchase Order (BRD R15, R16, R17, R29, Rule 1, Acceptance #5).
 * PO/Receipt quantities (orderedQty, receivedQty, openQty, quantityReceived) are in packs;
 * ledger RECEIPT movements are posted in base units (quantityReceived * unitsPerPack).
 * Supports partial deliveries across multiple receipts, enforces no over-receipt,
 * requires non-expired batchNo + expiryDate on every line, and posts RECEIPT movements via postMovement.
 */
export async function receiveAgainstPurchaseOrder(
  actor: ReceivingActor,
  input: {
    purchaseOrderId: string;
    supplierInvoiceNo?: string;
    notes?: string;
    lines: Array<{
      purchaseOrderLineId: string;
      quantityReceived: number;
      batchNo: string;
      expiryDate: string;
      costPerPack?: number;
    }>;
  },
) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  const parsedLines = input.lines.map((line) => {
    const parsedExpiry = parseExpiryDate(line.expiryDate);
    if (parsedExpiry < today) {
      throw new BadRequestError(
        `Cannot receive already-expired batch '${line.batchNo}' (expiry ${parsedExpiry.toISOString().slice(0, 10)})`,
      );
    }
    return {
      ...line,
      parsedExpiry,
    };
  });

  return prisma.$transaction(
    async (tx) => {
      // Acquire the PO advisory lock before reading the PO so parallel receipts cannot race past orderedQty.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`po:${actor.companyId}:${input.purchaseOrderId}`}))`;

      const po = await tx.purchaseOrder.findFirst({
        where: { id: input.purchaseOrderId, companyId: actor.companyId },
        include: {
          lines: {
            include: {
              productVariant: { select: { productId: true, unitsPerPack: true } },
            },
          },
        },
      });
      if (!po) throw new NotFoundError('Purchase order not found');

      assertSiteAccess(actor, po.siteId);

      if (po.status === PurchaseOrderStatus.CANCELLED) {
        throw new BadRequestError('Cannot receive against a cancelled purchase order');
      }
      if (po.status === PurchaseOrderStatus.RECEIVED) {
        throw new BadRequestError('Purchase order is already fully received');
      }

      const lineById = new Map(po.lines.map((l) => [l.id, { ...l }]));

      for (const line of parsedLines) {
        const poLine = lineById.get(line.purchaseOrderLineId);
        if (!poLine) {
          throw new NotFoundError(`Purchase order line ${line.purchaseOrderLineId} not found`);
        }
        const nextReceived = poLine.receivedQty + line.quantityReceived;
        if (nextReceived > poLine.orderedQty) {
          throw new BadRequestError(
            `Cannot receive more than ordered quantity for line ${poLine.id} (ordered ${poLine.orderedQty}, already received ${poLine.receivedQty}, attempted ${line.quantityReceived})`,
          );
        }
        poLine.receivedQty = nextReceived;
      }

      const receiptNo = `GRN-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const receipt = await tx.receipt.create({
        data: {
          companyId: actor.companyId,
          receiptNo,
          purchaseOrderId: po.id,
          siteId: po.siteId,
          supplierInvoiceNo: input.supplierInvoiceNo ?? null,
          notes: input.notes ?? null,
          receivedById: actor.id,
        },
      });

      const createdLines = [];
      for (const line of parsedLines) {
        const poLine = lineById.get(line.purchaseOrderLineId)!;
        const cost = line.costPerPack ?? poLine.unitCostPerPack ?? null;

        let batch = await tx.batch.findFirst({
          where: {
            companyId: actor.companyId,
            productVariantId: poLine.productVariantId,
            batchNo: line.batchNo,
          },
        });
        if (batch) {
          const existingExpiry = batch.expiryDate.toISOString().slice(0, 10);
          const incomingExpiry = line.parsedExpiry.toISOString().slice(0, 10);
          if (existingExpiry !== incomingExpiry) {
            throw new ConflictError(
              `Batch '${line.batchNo}' already exists with expiry ${existingExpiry} (received ${incomingExpiry})`,
            );
          }
        } else {
          const activeRecall = await tx.recall.findFirst({
            where: {
              companyId: actor.companyId,
              productId: poLine.productVariant.productId,
              batchNo: line.batchNo,
              status: RecallStatus.ACTIVE,
            },
            orderBy: { createdAt: 'desc' },
            select: { reason: true },
          });

          batch = await tx.batch.create({
            data: {
              companyId: actor.companyId,
              productVariantId: poLine.productVariantId,
              batchNo: line.batchNo,
              expiryDate: line.parsedExpiry,
              costPerPack: cost,
              ...(activeRecall
                ? { blockedAt: new Date(), blockReason: activeRecall.reason }
                : {}),
            },
          });
        }

        const receiptLine = await tx.receiptLine.create({
          data: {
            companyId: actor.companyId,
            receiptId: receipt.id,
            purchaseOrderLineId: poLine.id,
            productVariantId: poLine.productVariantId,
            batchId: batch.id,
            quantityReceived: line.quantityReceived,
            costPerPack: cost,
          },
        });
        createdLines.push(receiptLine);

        await tx.purchaseOrderLine.update({
          where: { id: poLine.id },
          data: { receivedQty: poLine.receivedQty },
        });

        await postMovement(
          {
            companyId: actor.companyId,
            actorId: actor.id,
            siteId: po.siteId,
            batchId: batch.id,
            type: MovementType.RECEIPT,
            quantity: line.quantityReceived * poLine.productVariant.unitsPerPack,
            reason: input.supplierInvoiceNo
              ? `Receipt ${receiptNo} (Invoice ${input.supplierInvoiceNo})`
              : `Receipt ${receiptNo}`,
            referenceType: 'RECEIPT',
            referenceId: receipt.id,
          },
          tx,
        );
      }

      const allFullyReceived = [...lineById.values()].every((l) => l.receivedQty === l.orderedQty);
      const nextStatus = allFullyReceived
        ? PurchaseOrderStatus.RECEIVED
        : PurchaseOrderStatus.PARTIALLY_RECEIVED;

      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: nextStatus },
      });

      return {
        ...receipt,
        purchaseOrderStatus: nextStatus,
        lines: createdLines,
        poLines: [...lineById.values()].map((l) => ({
          id: l.id,
          orderedQty: l.orderedQty,
          receivedQty: l.receivedQty,
          openQty: l.orderedQty - l.receivedQty,
        })),
      };
    },
    { maxWait: 20000, timeout: 20000 },
  );
}
