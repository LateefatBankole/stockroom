import { randomBytes } from 'crypto';
import { CountReason, CountStatus, MovementType, UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors';
import { postMovement } from '../ledger/ledger.service';

export interface Actor {
  id: string;
  companyId: string;
  role: UserRole;
  siteIds: string[];
}

export interface CreateCountInput {
  siteId: string;
  notes?: string;
  lines: { batchId: string; countedQty: number }[];
}

export interface DecisionInput {
  reason: CountReason;
  note?: string;
}

const TX_OPTIONS = { maxWait: 20000, timeout: 20000 };

// BRD rule 6: a store manager can approve up to 1 unit or 0.5% of the system quantity, whichever is more.
const SMALL_UNITS = 1;
const SMALL_PERCENT = 0.005;
// BRD rule 7: more than 50 units or Rs 5,000 at cost on one line needs an administrator.
const ADMIN_UNITS = 50;
const ADMIN_VALUE = 5000;

const LEVEL: Record<string, number> = {
  STORE_MANAGER: 1,
  WAREHOUSE_MANAGER: 2,
  ADMINISTRATOR: 3,
};
const LEVEL_ROLE: Record<number, string> = {
  1: 'STORE_MANAGER',
  2: 'WAREHOUSE_MANAGER',
  3: 'ADMINISTRATOR',
};
const LEVEL_TEXT: Record<number, string> = {
  1: 'a store manager, a warehouse manager or an administrator',
  2: 'a warehouse manager or an administrator',
  3: 'only an administrator',
};

function canActAt(actor: Actor, siteId: string): boolean {
  return actor.role === UserRole.ADMINISTRATOR || actor.siteIds.includes(siteId);
}

function levelOf(actor: Actor): number {
  return LEVEL[actor.role] ?? 0;
}

function newCountNo(): string {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `CNT-${day}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

/** Which approval level one line needs: 0 none, 1 store manager, 2 warehouse manager, 3 administrator. */
export function requiredLevel(expected: number, difference: number, costPerUnit: number): number {
  const abs = Math.abs(difference);
  if (abs === 0) return 0;
  if (abs > ADMIN_UNITS || abs * costPerUnit > ADMIN_VALUE) return 3;
  if (abs <= Math.max(SMALL_UNITS, expected * SMALL_PERCENT)) return 1;
  return 2;
}

async function costInfo(db: any, companyId: string, batchIds: string[]) {
  const rows: any[] = await db.batch.findMany({
    where: { companyId, id: { in: batchIds } },
    select: {
      id: true,
      batchNo: true,
      expiryDate: true,
      costPerPack: true,
      productVariant: { select: { unitsPerPack: true, defaultCostPerPack: true } },
    },
  });
  return new Map<string, { batchNo: string; expiryDate: Date; costPerUnit: number }>(
    rows.map(
      (b) =>
        [
          b.id,
          {
            batchNo: b.batchNo,
            expiryDate: b.expiryDate,
            costPerUnit:
              Number(b.costPerPack ?? b.productVariant?.defaultCostPerPack ?? 0) /
              Math.max(1, Number(b.productVariant?.unitsPerPack ?? 1)),
          },
        ] as [string, { batchNo: string; expiryDate: Date; costPerUnit: number }],
    ),
  );
}

/**
 * Record what was found. Nothing changes in stock here. A difference waits for approval (R25);
 * no difference completes at once. The counter is not shown the system figure (R24).
 * The system figure is read in the same transaction that saves the count.
 */
export async function createCount(actor: Actor, input: CreateCountInput) {
  if (!canActAt(actor, input.siteId)) {
    throw new ForbiddenError('You can only count at your own site(s)');
  }
  const batchIds = input.lines.map((l) => l.batchId);
  if (new Set(batchIds).size !== batchIds.length) {
    throw new BadRequestError('Each batch can only be counted once in a count');
  }

  return prisma.$transaction(async (tx) => {
    const site = await tx.site.findFirst({
      where: { id: input.siteId, companyId: actor.companyId, isActive: true },
      select: { id: true },
    });
    if (!site) throw new NotFoundError('Site not found');

    const batches = await tx.batch.findMany({
      where: { companyId: actor.companyId, id: { in: batchIds } },
      select: { id: true, productVariantId: true },
    });
    if (batches.length !== batchIds.length) throw new NotFoundError('One or more batches not found');
    const variantByBatch = new Map<string, string>(
      batches.map((b) => [b.id, b.productVariantId] as [string, string]),
    );

    const balances = await tx.stockMovement.groupBy({
      by: ['batchId'],
      where: { companyId: actor.companyId, siteId: input.siteId, batchId: { in: batchIds } },
      _sum: { quantity: true },
    });
    const expected = new Map<string, number>(
      balances.map((b) => [b.batchId, b._sum.quantity ?? 0] as [string, number]),
    );

    const rows = input.lines.map((l) => {
      const systemQty = expected.get(l.batchId) ?? 0;
      return {
        batchId: l.batchId,
        productVariantId: variantByBatch.get(l.batchId)!,
        countedQty: l.countedQty,
        expectedQty: systemQty,
        difference: l.countedQty - systemQty,
      };
    });
    const hasDifference = rows.some((r) => r.difference !== 0);

    const count = await tx.count.create({
      data: {
        companyId: actor.companyId,
        countNo: newCountNo(),
        siteId: input.siteId,
        status: hasDifference ? CountStatus.PENDING_APPROVAL : CountStatus.COMPLETED,
        notes: input.notes ?? null,
        countedById: actor.id,
      },
    });
    for (const r of rows) {
      await tx.countLine.create({
        data: {
          companyId: actor.companyId,
          countId: count.id,
          productVariantId: r.productVariantId,
          batchId: r.batchId,
          countedQty: r.countedQty,
          expectedQty: r.expectedQty,
          difference: r.difference,
        },
      });
    }
    return { id: count.id, countNo: count.countNo, status: count.status, lineCount: rows.length };
  }, TX_OPTIONS);
}

/** What an approver sees: the system figure, the difference, and who may approve it. */
export async function getCountForApprover(actor: Actor, countId: string) {
  const level = levelOf(actor);
  if (level === 0) throw new ForbiddenError('Your role cannot view count figures');

  const count = await prisma.count.findFirst({
    where: { id: countId, companyId: actor.companyId },
    include: { lines: true },
  });
  if (!count) throw new NotFoundError('Count not found');
  if (level === 1 && !canActAt(actor, count.siteId)) {
    throw new ForbiddenError('You can only view counts at your own site(s)');
  }

  const info = await costInfo(prisma, actor.companyId, count.lines.map((l) => l.batchId));
  let needed = 0;
  const lines = count.lines.map((l) => {
    const i = info.get(l.batchId);
    needed = Math.max(needed, requiredLevel(l.expectedQty, l.difference, i?.costPerUnit ?? 0));
    return {
      id: l.id,
      batchId: l.batchId,
      batchNo: i?.batchNo ?? null,
      expiryDate: i?.expiryDate ?? null,
      countedQty: l.countedQty,
      expectedQty: l.expectedQty,
      difference: l.difference,
      reason: l.reason,
      note: l.note,
    };
  });
  return {
    id: count.id,
    countNo: count.countNo,
    siteId: count.siteId,
    status: count.status,
    createdAt: count.createdAt,
    decisionNote: count.decisionNote,
    requiredApprover: needed > 0 ? LEVEL_ROLE[needed] : null,
    lines,
  };
}

/** Counts waiting for a decision. A store manager sees only their own sites. */
export async function listPendingCounts(actor: Actor) {
  const level = levelOf(actor);
  if (level === 0) throw new ForbiddenError('Your role cannot view counts');
  const counts = await prisma.count.findMany({
    where: {
      companyId: actor.companyId,
      status: CountStatus.PENDING_APPROVAL,
      ...(level === 1 ? { siteId: { in: actor.siteIds } } : {}),
    },
    include: { lines: true },
    orderBy: { createdAt: 'asc' },
  });
  return counts.map((c) => ({
    id: c.id,
    countNo: c.countNo,
    siteId: c.siteId,
    createdAt: c.createdAt,
    lineCount: c.lines.length,
  }));
}

/**
 * Approve a pending count. Posts one ADJUSTMENT per differing line, in one transaction.
 * The status is claimed with a conditional update, so two approvals cannot both post.
 */
export async function approveCount(actor: Actor, countId: string, input: DecisionInput) {
  const note = input.note?.trim() || null;
  if (input.reason === CountReason.OTHER && !note) {
    throw new BadRequestError('A note is required when the reason is Other');
  }
  const level = levelOf(actor);
  if (level === 0) throw new ForbiddenError('Your role cannot approve counts');

  return prisma.$transaction(async (tx) => {
    const count = await tx.count.findFirst({
      where: { id: countId, companyId: actor.companyId },
      include: { lines: true },
    });
    if (!count) throw new NotFoundError('Count not found');
    if (level === 1 && !canActAt(actor, count.siteId)) {
      throw new ForbiddenError('You can only approve counts at your own site(s)');
    }
    if (count.status === CountStatus.APPROVED || count.status === CountStatus.REJECTED) {
      throw new ConflictError('This count has already been decided');
    }
    if (count.status !== CountStatus.PENDING_APPROVAL) {
      throw new ConflictError('This count has no difference, so nothing needs approval');
    }

    const differing = count.lines.filter((l) => l.difference !== 0);
    const info = await costInfo(tx, actor.companyId, differing.map((l) => l.batchId));
    let needed = 0;
    for (const l of differing) {
      needed = Math.max(
        needed,
        requiredLevel(l.expectedQty, l.difference, info.get(l.batchId)?.costPerUnit ?? 0),
      );
    }
    if (level < needed) {
      throw new ForbiddenError(`This count needs approval from ${LEVEL_TEXT[needed]}`);
    }

    const claimed = await tx.count.updateMany({
      where: { id: count.id, companyId: actor.companyId, status: CountStatus.PENDING_APPROVAL },
      data: {
        status: CountStatus.APPROVED,
        decidedById: actor.id,
        decidedAt: new Date(),
        decisionNote: note,
      },
    });
    if (claimed.count !== 1) throw new ConflictError('This count has already been decided');

    for (const l of differing) {
      await tx.countLine.update({ where: { id: l.id }, data: { reason: input.reason, note } });
      await postMovement(
        {
          companyId: actor.companyId,
          actorId: actor.id,
          siteId: count.siteId,
          batchId: l.batchId,
          type: MovementType.ADJUSTMENT,
          quantity: l.difference,
          reason: `Count ${count.countNo}: ${input.reason}${note ? ' - ' + note : ''}`,
          referenceType: 'COUNT',
          referenceId: count.id,
        },
        tx,
      );
    }

    return { id: count.id, countNo: count.countNo, status: CountStatus.APPROVED, adjustments: differing.length };
  }, TX_OPTIONS);
}

/** Reject a pending count. No stock changes. */
export async function rejectCount(actor: Actor, countId: string, input: { note: string }) {
  const level = levelOf(actor);
  if (level === 0) throw new ForbiddenError('Your role cannot reject counts');

  return prisma.$transaction(async (tx) => {
    const count = await tx.count.findFirst({ where: { id: countId, companyId: actor.companyId } });
    if (!count) throw new NotFoundError('Count not found');
    if (level === 1 && !canActAt(actor, count.siteId)) {
      throw new ForbiddenError('You can only reject counts at your own site(s)');
    }
    const claimed = await tx.count.updateMany({
      where: { id: count.id, companyId: actor.companyId, status: CountStatus.PENDING_APPROVAL },
      data: {
        status: CountStatus.REJECTED,
        decidedById: actor.id,
        decidedAt: new Date(),
        decisionNote: input.note.trim(),
      },
    });
    if (claimed.count !== 1) throw new ConflictError('This count is not waiting for a decision');
    return { id: count.id, countNo: count.countNo, status: CountStatus.REJECTED };
  }, TX_OPTIONS);
}
