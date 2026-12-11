import { Prisma, ScheduleType, UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../lib/errors';
import {
  CreateProductInput,
  UpdateProductInput,
  UpdateVariantInput,
  VariantInput,
} from './products.schemas';

export interface SearchProductsQuery {
  search?: string;
  scheduleType?: ScheduleType;
  itemGroup?: string;
  includeDiscontinued?: boolean;
  includeInactive?: boolean;
  page?: number;
  limit?: number;
}

const productInclude = {
  variants: {
    orderBy: [{ isDefaultPack: 'desc' as const }, { unitsPerPack: 'asc' as const }],
  },
};

export async function searchProducts(companyId: string, query: SearchProductsQuery) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 25));
  const skip = (page - 1) * limit;
  const term = query.search?.trim();

  const where: Prisma.ProductWhereInput = {
    companyId,
    ...(query.includeInactive ? {} : { isActive: true }),
    ...(query.includeDiscontinued === false ? { isDiscontinued: false } : {}),
    ...(query.scheduleType ? { scheduleType: query.scheduleType } : {}),
    ...(query.itemGroup
      ? { itemGroup: { equals: query.itemGroup, mode: 'insensitive' } }
      : {}),
    ...(term
      ? {
          OR: [
            { name: { contains: term, mode: 'insensitive' } },
            { genericName: { contains: term, mode: 'insensitive' } },
            { manufacturer: { contains: term, mode: 'insensitive' } },
            {
              variants: {
                some: {
                  isActive: true,
                  OR: [
                    { sku: { contains: term, mode: 'insensitive' } },
                    { barcode: { contains: term, mode: 'insensitive' } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: productInclude,
      orderBy: [{ name: 'asc' }],
      skip,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export async function getProductById(companyId: string, productId: string) {
  const product = await prisma.product.findFirst({
    where: { id: productId, companyId },
    include: productInclude,
  });
  if (!product) {
    throw new NotFoundError('Not found');
  }
  return product;
}

function normalizeDefaultPack(variants: VariantInput[]) {
  const hasDefault = variants.some((v) => v.isDefaultPack);
  return variants.map((v, index) => ({
    ...v,
    isDefaultPack: hasDefault ? Boolean(v.isDefaultPack) : index === 0,
  }));
}

export async function createProduct(
  companyId: string,
  input: CreateProductInput,
  actorRole: UserRole,
) {
  if (
    input.scheduleType &&
    input.scheduleType !== ScheduleType.NONE &&
    actorRole !== UserRole.PHARMACIST &&
    actorRole !== UserRole.ADMINISTRATOR
  ) {
    throw new ForbiddenError('Only a Pharmacist or Administrator can create Schedule H items');
  }

  const normalizedVariants = normalizeDefaultPack(input.variants);

  // Check duplicate SKUs or non-null barcodes within the same payload before hitting DB
  const skus = new Set<string>();
  const barcodes = new Set<string>();
  for (const v of normalizedVariants) {
    if (skus.has(v.sku)) {
      throw new BadRequestError(`Duplicate SKU in request: ${v.sku}`);
    }
    skus.add(v.sku);

    if (v.barcode) {
      if (barcodes.has(v.barcode)) {
        throw new BadRequestError(`Duplicate barcode in request: ${v.barcode}`);
      }
      barcodes.add(v.barcode);
    }
  }

  return prisma.product.create({
    data: {
      companyId,
      name: input.name,
      genericName: input.genericName ?? null,
      manufacturer: input.manufacturer ?? null,
      form: input.form,
      strength: input.strength ?? null,
      hsnCode: input.hsnCode ?? null,
      itemGroup: input.itemGroup ?? null,
      baseUnit: input.baseUnit,
      scheduleType: input.scheduleType ?? ScheduleType.NONE,
      variants: {
        create: normalizedVariants.map((v) => ({
          companyId,
          sku: v.sku,
          barcode: v.barcode ?? null,
          packLabel: v.packLabel,
          unitsPerPack: v.unitsPerPack,
          defaultCostPerPack: v.defaultCostPerPack ?? null,
          mrpPerPack: v.mrpPerPack ?? null,
          isDefaultPack: v.isDefaultPack,
        })),
      },
    },
    include: productInclude,
  });
}

export async function updateProduct(
  companyId: string,
  productId: string,
  input: UpdateProductInput,
  actorRole: UserRole,
) {
  const existing = await prisma.product.findFirst({
    where: { id: productId, companyId },
  });
  if (!existing) {
    throw new NotFoundError('Not found');
  }

  if (
    input.scheduleType !== undefined &&
    input.scheduleType !== existing.scheduleType &&
    actorRole !== UserRole.PHARMACIST
  ) {
    throw new ForbiddenError('Only a Pharmacist can mark or unmark Schedule H items');
  }

  return prisma.product.update({
    where: { id: productId },
    data: input,
    include: productInclude,
  });
}

export async function updateProductSchedule(
  companyId: string,
  productId: string,
  scheduleType: ScheduleType,
) {
  const existing = await prisma.product.findFirst({
    where: { id: productId, companyId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError('Not found');
  }

  return prisma.product.update({
    where: { id: productId },
    data: { scheduleType },
    include: productInclude,
  });
}

export async function updateProductStatus(
  companyId: string,
  productId: string,
  status: { isDiscontinued?: boolean; isActive?: boolean },
) {
  const existing = await prisma.product.findFirst({
    where: { id: productId, companyId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError('Not found');
  }

  return prisma.product.update({
    where: { id: productId },
    data: {
      ...(status.isDiscontinued !== undefined ? { isDiscontinued: status.isDiscontinued } : {}),
      ...(status.isActive !== undefined ? { isActive: status.isActive } : {}),
    },
    include: productInclude,
  });
}

export async function addProductVariant(
  companyId: string,
  productId: string,
  input: VariantInput,
) {
  const product = await prisma.product.findFirst({
    where: { id: productId, companyId },
    select: { id: true },
  });
  if (!product) {
    throw new NotFoundError('Not found');
  }

  return prisma.$transaction(async (tx) => {
    if (input.isDefaultPack) {
      await tx.productVariant.updateMany({
        where: { productId, companyId },
        data: { isDefaultPack: false },
      });
    }

    return tx.productVariant.create({
      data: {
        companyId,
        productId,
        sku: input.sku,
        barcode: input.barcode ?? null,
        packLabel: input.packLabel,
        unitsPerPack: input.unitsPerPack,
        defaultCostPerPack: input.defaultCostPerPack ?? null,
        mrpPerPack: input.mrpPerPack ?? null,
        isDefaultPack: input.isDefaultPack ?? false,
      },
    });
  });
}

export async function updateProductVariant(
  companyId: string,
  productId: string,
  variantId: string,
  input: UpdateVariantInput,
) {
  const variant = await prisma.productVariant.findFirst({
    where: { id: variantId, productId, companyId },
  });
  if (!variant) {
    throw new NotFoundError('Not found');
  }

  return prisma.$transaction(async (tx) => {
    if (input.isDefaultPack) {
      await tx.productVariant.updateMany({
        where: { productId, companyId, id: { not: variantId } },
        data: { isDefaultPack: false },
      });
    }

    return tx.productVariant.update({
      where: { id: variantId },
      data: input,
    });
  });
}

export async function setVariantStatus(
  companyId: string,
  productId: string,
  variantId: string,
  isActive: boolean,
) {
  const variant = await prisma.productVariant.findFirst({
    where: { id: variantId, productId, companyId },
  });
  if (!variant) {
    throw new NotFoundError('Not found');
  }

  return prisma.productVariant.update({
    where: { id: variantId },
    data: { isActive },
  });
}
