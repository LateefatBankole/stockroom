import { z } from 'zod';

export const createSupplierSchema = z.object({
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(160),
  address: z.string().trim().max(300).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().optional(),
  gstin: z.string().trim().max(20).optional(),
  nearExpiryReturnDays: z.number().int().min(0).max(365).optional(),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().min(1),
  siteId: z.string().min(1),
  notes: z.string().trim().max(500).optional(),
  lines: z
    .array(
      z.object({
        productVariantId: z.string().min(1),
        orderedQty: z.number().int().positive(),
        unitCostPerPack: z.number().nonnegative().optional(),
      }),
    )
    .min(1)
    .max(200),
});

export const createReceiptSchema = z.object({
  purchaseOrderId: z.string().min(1),
  supplierInvoiceNo: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
  lines: z
    .array(
      z.object({
        purchaseOrderLineId: z.string().min(1),
        quantityReceived: z.number().int().positive(),
        batchNo: z.string().trim().min(1).max(64),
        expiryDate: z.string().trim().min(1),
        costPerPack: z.number().nonnegative().optional(),
      }),
    )
    .min(1)
    .max(200),
});
