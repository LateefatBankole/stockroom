import { RecallActionType, RecallStatus } from '@prisma/client';
import { z } from 'zod';

export const createRecallSchema = z.object({
  productId: z.string().min(1),
  batchNo: z.string().trim().min(1).max(64),
  reason: z.string().trim().min(1).max(500),
  notes: z.string().trim().max(1000).optional(),
});

export const liftRecallSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});

export const listRecallsQuerySchema = z.object({
  status: z.nativeEnum(RecallStatus).optional(),
  productId: z.string().min(1).optional(),
  batchNo: z.string().trim().min(1).optional(),
});

export const disposeRecallSchema = z.object({
  siteId: z.string().min(1),
  batchId: z.string().min(1),
  action: z.nativeEnum(RecallActionType),
  quantity: z.number().int().positive(),
  reason: z.string().trim().min(1).max(500),
  supplierId: z.string().min(1).optional(),
  referenceNo: z.string().trim().max(80).optional(),
});
