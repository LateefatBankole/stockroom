import { SiteType, UserRole } from '@prisma/client';
import { z } from 'zod';

const optionalTrimmedString = z
  .string()
  .trim()
  .transform((val) => (val === '' ? undefined : val))
  .optional();

export const updateCompanySchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  address: optionalTrimmedString,
  phone: optionalTrimmedString,
  email: z
    .string()
    .trim()
    .email()
    .optional()
    .or(z.literal('').transform(() => undefined)),
  gstin: optionalTrimmedString,
  drugLicenseNo: optionalTrimmedString,
  logoUrl: optionalTrimmedString,
  nearExpiryDaysDefault: z.coerce.number().int().min(1).max(365).optional(),
});

export const createSiteSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2).max(120),
  type: z.nativeEnum(SiteType),
  address: optionalTrimmedString,
  phone: optionalTrimmedString,
  gstin: optionalTrimmedString,
  drugLicenseNo: optionalTrimmedString,
  is24Hours: z.boolean().optional().default(false),
});

export const updateSiteSchema = createSiteSchema.partial();

export const statusToggleSchema = z.object({
  isActive: z.boolean(),
});

export const createLocationSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(30)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(1).max(100),
  zone: optionalTrimmedString,
});

export const updateLocationSchema = createLocationSchema.partial();

export const createUserSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  employeeCode: optionalTrimmedString,
  fullName: z.string().trim().min(2).max(120),
  phone: optionalTrimmedString,
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.nativeEnum(UserRole),
  siteIds: z.array(z.string().min(1)).min(1, 'User must be assigned to at least one site'),
});

export const updateUserSchema = z.object({
  employeeCode: optionalTrimmedString,
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: optionalTrimmedString,
  password: z.string().min(8).optional(),
  role: z.nativeEnum(UserRole).optional(),
  siteIds: z.array(z.string().min(1)).min(1).optional(),
});

export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CreateSiteInput = z.infer<typeof createSiteSchema>;
export type UpdateSiteInput = z.infer<typeof updateSiteSchema>;
export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
