import { MovementType, Prisma, RecallActionType, RecallStatus, UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../lib/errors';
import { postMovement } from '../ledger/ledger.service';
import { getInTransit } from '../transfers/transfers.service';

export interface RecallActor {
  id: string;
  companyId: string;
  role: UserRole;
  siteIds: string[];
}

const HEAD_OFFICE_WAREHOUSE_CODE = 'WH-SATPUR';
const TX_OPTIONS = { maxWait: 20000, timeout: 20000 };

/**
 * Head-office recall authority: Administrators, or Pharmacists assigned to the Satpur warehouse site.
 */
async function assertHeadOfficeRecallActor(actor: RecallActor) {
  if (actor.role === UserRole.ADMINISTRATOR) return;

  if (actor.role === UserRole.PHARMACIST && actor.siteIds.length > 0) {
    const satpurSite = await prisma.site.findFirst({
      where: {
        companyId: actor.companyId,
        id: { in: actor.siteIds },
        code: HEAD_OFFICE_WAREHOUSE_CODE,
        isActive: true,
      },
      select: { id: true },
    });
    if (satpurSite) return;
  }

  throw new ForbiddenError(
    'Only administrators or head-office pharmacists (Satpur warehouse) may manage recalls',
  );
}

function assertSiteAccess(actor: RecallActor, siteId: string) {
  if (actor.role !== UserRole.ADMINISTRATOR && !actor.siteIds.includes(siteId)) {
    throw new ForbiddenError('You can only perform actions at your assigned site(s)');
  }
}

/**
 * Enter a batch recall. Matches every Batch with the same batchNo across all pack variants
 * of the product and sets blockedAt + blockReason on each of them.
 */
export async function createRecall(
  actor: RecallActor,
  input: {
    productId: string;
    batchNo: string;
    reason: string;
    notes?: string;
  },
) {
  await assertHeadOfficeRecallActor(actor);

  const product = await prisma.product.findFirst({
    where: { id: input.productId, companyId: actor.companyId },
    select: { id: true, name: true },
  });
  if (!product) throw new NotFoundError('Product not found');

  return prisma.$transaction(async (tx) => {
    const lockKey = `recall:${actor.companyId}:${input.productId}:${input.batchNo}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const recallNo = `REC-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const recall = await tx.recall.create({
      data: {
        companyId: actor.companyId,
        recallNo,
        productId: input.productId,
        batchNo: input.batchNo,
        status: RecallStatus.ACTIVE,
        reason: input.reason,
        notes: input.notes ?? null,
        createdById: actor.id,
      },
    });

    const matchingBatches = await tx.batch.findMany({
      where: {
        companyId: actor.companyId,
        batchNo: input.batchNo,
        productVariant: { productId: input.productId },
      },
      select: { id: true, blockedAt: true },
    });

    if (matchingBatches.length > 0) {
      const now = new Date();
      const unblockedIds = matchingBatches.filter((b) => !b.blockedAt).map((b) => b.id);
      const alreadyBlockedIds = matchingBatches.filter((b) => b.blockedAt).map((b) => b.id);

      if (unblockedIds.length > 0) {
        await tx.batch.updateMany({
          where: { companyId: actor.companyId, id: { in: unblockedIds } },
          data: { blockedAt: now, blockReason: input.reason },
        });
      }
      if (alreadyBlockedIds.length > 0) {
        await tx.batch.updateMany({
          where: { companyId: actor.companyId, id: { in: alreadyBlockedIds } },
          data: { blockReason: input.reason },
        });
      }
    }

    return {
      ...recall,
      productName: product.name,
      blockedBatchCount: matchingBatches.length,
      blockedBatchIds: matchingBatches.map((b) => b.id),
    };
  }, TX_OPTIONS);
}

/**
 * Lift an active recall. Keeps the original recall on record with who/when/why,
 * and clears Batch.blockedAt only if no other active recall covers that batch.
 */
export async function liftRecall(
  actor: RecallActor,
  recallId: string,
  input: { reason: string },
) {
  await assertHeadOfficeRecallActor(actor);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.recall.findFirst({
      where: { id: recallId, companyId: actor.companyId },
    });
    if (!existing) throw new NotFoundError('Recall not found');
    if (existing.status === RecallStatus.LIFTED) {
      throw new BadRequestError('Recall is already lifted');
    }

    const lockKey = `recall:${actor.companyId}:${existing.productId}:${existing.batchNo}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const updated = await tx.recall.update({
      where: { id: existing.id },
      data: {
        status: RecallStatus.LIFTED,
        liftedAt: new Date(),
        liftedById: actor.id,
        liftReason: input.reason,
      },
    });

    const otherActive = await tx.recall.findFirst({
      where: {
        companyId: actor.companyId,
        productId: existing.productId,
        batchNo: existing.batchNo,
        status: RecallStatus.ACTIVE,
        id: { not: existing.id },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, reason: true },
    });

    const matchingBatches = await tx.batch.findMany({
      where: {
        companyId: actor.companyId,
        batchNo: existing.batchNo,
        productVariant: { productId: existing.productId },
      },
      select: { id: true },
    });
    const batchIds = matchingBatches.map((b) => b.id);

    let unblockedBatchCount = 0;
    if (batchIds.length > 0) {
      if (otherActive) {
        await tx.batch.updateMany({
          where: { companyId: actor.companyId, id: { in: batchIds } },
          data: { blockReason: otherActive.reason },
        });
      } else {
        await tx.batch.updateMany({
          where: { companyId: actor.companyId, id: { in: batchIds } },
          data: { blockedAt: null, blockReason: null },
        });
        unblockedBatchCount = batchIds.length;
      }
    }

    return {
      ...updated,
      unblockedBatchCount,
      stillBlockedByOtherRecall: Boolean(otherActive),
    };
  }, TX_OPTIONS);
}

export async function listRecalls(
  companyId: string,
  filters?: { status?: RecallStatus; productId?: string; batchNo?: string },
) {
  return prisma.recall.findMany({
    where: {
      companyId,
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.productId ? { productId: filters.productId } : {}),
      ...(filters?.batchNo ? { batchNo: filters.batchNo } : {}),
    },
    include: {
      product: { select: { id: true, name: true, baseUnit: true } },
      createdBy: { select: { id: true, fullName: true, role: true } },
      liftedBy: { select: { id: true, fullName: true, role: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getRecall(companyId: string, recallId: string) {
  const recall = await prisma.recall.findFirst({
    where: { id: recallId, companyId },
    include: {
      product: { select: { id: true, name: true, baseUnit: true } },
      createdBy: { select: { id: true, fullName: true, role: true } },
      liftedBy: { select: { id: true, fullName: true, role: true } },
      dispositions: {
        include: {
          site: { select: { id: true, code: true, name: true } },
          batch: { select: { id: true, batchNo: true, productVariantId: true } },
          supplier: { select: { id: true, code: true, name: true } },
          performedBy: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });
  if (!recall) throw new NotFoundError('Recall not found');
  return recall;
}

/**
 * One-page-per-shop pull list for a recall, plus the van (in-transit) section
 * sourced from getInTransit(), matched by batchNo across all pack variants.
 */
export async function getRecallPullList(companyId: string, recallId: string) {
  const recall = await prisma.recall.findFirst({
    where: { id: recallId, companyId },
    include: {
      product: { select: { id: true, name: true, baseUnit: true } },
    },
  });
  if (!recall) throw new NotFoundError('Recall not found');

  const batches = await prisma.batch.findMany({
    where: {
      companyId,
      batchNo: recall.batchNo,
      productVariant: { productId: recall.productId },
    },
    include: {
      productVariant: {
        select: { id: true, sku: true, packLabel: true, unitsPerPack: true },
      },
    },
  });

  const batchById = new Map(batches.map((b) => [b.id, b]));
  const batchIds = batches.map((b) => b.id);

  const grouped = batchIds.length
    ? await prisma.stockMovement.groupBy({
        by: ['siteId', 'batchId'],
        where: { companyId, batchId: { in: batchIds } },
        _sum: { quantity: true },
      })
    : [];

  const nonZero = grouped.filter((r) => (r._sum.quantity ?? 0) > 0);
  const siteIds = [...new Set(nonZero.map((r) => r.siteId))];
  const sites = siteIds.length
    ? await prisma.site.findMany({
        where: { companyId, id: { in: siteIds } },
        select: { id: true, code: true, name: true, type: true },
      })
    : [];
  const siteById = new Map(sites.map((s) => [s.id, s]));

  const shopMap = new Map<
    string,
    {
      siteId: string;
      siteCode: string;
      siteName: string;
      siteType: string;
      totalUnits: number;
      items: Array<{
        batchId: string;
        batchNo: string;
        expiryDate: Date;
        productVariantId: string;
        sku: string;
        packLabel: string;
        unitsPerPack: number;
        quantityOnHand: number;
        packsOnHand: number;
      }>;
    }
  >();

  for (const row of nonZero) {
    const site = siteById.get(row.siteId);
    const batch = batchById.get(row.batchId);
    if (!site || !batch) continue;

    const qty = row._sum.quantity ?? 0;
    let shop = shopMap.get(site.id);
    if (!shop) {
      shop = {
        siteId: site.id,
        siteCode: site.code,
        siteName: site.name,
        siteType: site.type,
        totalUnits: 0,
        items: [],
      };
      shopMap.set(site.id, shop);
    }

    shop.totalUnits += qty;
    shop.items.push({
      batchId: batch.id,
      batchNo: batch.batchNo,
      expiryDate: batch.expiryDate,
      productVariantId: batch.productVariant.id,
      sku: batch.productVariant.sku,
      packLabel: batch.productVariant.packLabel,
      unitsPerPack: batch.productVariant.unitsPerPack,
      quantityOnHand: qty,
      packsOnHand: Number((qty / batch.productVariant.unitsPerPack).toFixed(2)),
    });
  }

  const shops = [...shopMap.values()].sort((a, b) => a.siteCode.localeCompare(b.siteCode));

  const allInTransit = await getInTransit(companyId, recall.productId);
  const vanLines = allInTransit.filter((line) => line.batchNo === recall.batchNo);
  const vanTotalUnits = vanLines.reduce((sum, l) => sum + l.quantity, 0);

  return {
    recall: {
      id: recall.id,
      recallNo: recall.recallNo,
      status: recall.status,
      batchNo: recall.batchNo,
      reason: recall.reason,
      productId: recall.productId,
      productName: recall.product.name,
      baseUnit: recall.product.baseUnit,
      createdAt: recall.createdAt,
      liftedAt: recall.liftedAt,
      liftReason: recall.liftReason,
    },
    shops,
    van: {
      totalUnits: vanTotalUnits,
      lines: vanLines,
    },
  };
}

/**
 * Return to supplier or write off recalled stock at a site.
 * Posts negative RETURN or ADJUSTMENT movement via postMovement(..., tx) and logs RecallDisposition.
 */
export async function disposeRecalledStock(
  actor: RecallActor,
  recallId: string,
  input: {
    siteId: string;
    batchId: string;
    action: RecallActionType;
    quantity: number;
    reason: string;
    supplierId?: string;
    referenceNo?: string;
  },
) {
  assertSiteAccess(actor, input.siteId);

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const recall = await tx.recall.findFirst({
      where: { id: recallId, companyId: actor.companyId },
    });
    if (!recall) throw new NotFoundError('Recall not found');
    if (recall.status !== RecallStatus.ACTIVE) {
      throw new BadRequestError('Cannot dispose stock under a lifted recall');
    }

    const batch = await tx.batch.findFirst({
      where: {
        id: input.batchId,
        companyId: actor.companyId,
        batchNo: recall.batchNo,
        productVariant: { productId: recall.productId },
      },
      select: { id: true, blockedAt: true },
    });
    if (!batch) {
      throw new NotFoundError('Recalled batch not found for this recall');
    }

    if (input.supplierId) {
      const supplier = await tx.supplier.findFirst({
        where: { id: input.supplierId, companyId: actor.companyId, isActive: true },
        select: { id: true },
      });
      if (!supplier) throw new NotFoundError('Supplier not found');
    }

    const isReturn = input.action === RecallActionType.RETURN_TO_SUPPLIER;
    const movement = await postMovement(
      {
        companyId: actor.companyId,
        actorId: actor.id,
        siteId: input.siteId,
        batchId: batch.id,
        type: isReturn ? MovementType.RETURN : MovementType.ADJUSTMENT,
        quantity: -input.quantity,
        reason: input.reason,
        referenceType: isReturn ? 'RECALL_RETURN' : 'RECALL_WRITEOFF',
        referenceId: recall.id,
      },
      tx,
    );

    const disposition = await tx.recallDisposition.create({
      data: {
        companyId: actor.companyId,
        recallId: recall.id,
        siteId: input.siteId,
        batchId: batch.id,
        action: input.action,
        quantity: input.quantity,
        supplierId: input.supplierId ?? null,
        referenceNo: input.referenceNo ?? null,
        reason: input.reason,
        performedById: actor.id,
      },
    });

    return { disposition, movement };
  }, TX_OPTIONS);
}
