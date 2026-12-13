import { ScheduleType } from '@prisma/client';
import { z } from 'zod';

const optionalTrimmed = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

const optionalPositiveDecimal = z
  .union([z.string(), z.number()])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isNaN(num) ? NaN : num;
  })
  .refine((val) => val === null || (!Number.isNaN(val) && val >= 0), {
    message: 'Must be a non-negative number',
  })
  .nullable()
  .optional();

export const variantInputSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1, 'SKU / internal code is required')
    .max(60)
    .transform((v) => v.toUpperCase()),
  barcode: optionalTrimmed,
  packLabel: z.string().trim().min(1, 'Pack label is required').max(80),
  unitsPerPack: z.coerce
    .number()
    .int('Units per pack must be a whole number')
    .min(1, 'Units per pack must be at least 1'),
  defaultCostPerPack: optionalPositiveDecimal,
  mrpPerPack: optionalPositiveDecimal,
  isDefaultPack: z.boolean().optional().default(false),
});

export const updateVariantSchema = variantInputSchema.partial();

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Item name is required').max(180),
  genericName: optionalTrimmed,
  manufacturer: optionalTrimmed,
  form: z.string().trim().min(1, 'Form is required').max(60),
  strength: optionalTrimmed,
  hsnCode: optionalTrimmed,
  itemGroup: optionalTrimmed,
  baseUnit: z
    .string()
    .trim()
    .min(1, 'Smallest sold unit is required')
    .max(40)
    .transform((v) => v.toLowerCase()),
  scheduleType: z.nativeEnum(ScheduleType).optional().default(ScheduleType.NONE),
  variants: z
    .array(variantInputSchema)
    .min(1, 'At least one pack variant is required'),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(180).optional(),
  genericName: optionalTrimmed,
  manufacturer: optionalTrimmed,
  form: z.string().trim().min(1).max(60).optional(),
  strength: optionalTrimmed,
  hsnCode: optionalTrimmed,
  itemGroup: optionalTrimmed,
  baseUnit: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .transform((v) => v.toLowerCase())
    .optional(),
  scheduleType: z.nativeEnum(ScheduleType).optional(),
});

export const updateScheduleSchema = z.object({
  scheduleType: z.nativeEnum(ScheduleType),
});

export const updateProductStatusSchema = z
  .object({
    isDiscontinued: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => v.isDiscontinued !== undefined || v.isActive !== undefined, {
    message: 'Provide isDiscontinued or isActive',
  });

export const variantStatusSchema = z.object({
  isActive: z.boolean(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type VariantInput = z.infer<typeof variantInputSchema>;
export type UpdateVariantInput = z.infer<typeof updateVariantSchema>;
