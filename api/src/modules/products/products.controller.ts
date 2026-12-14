import { ScheduleType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  updateScheduleSchema,
  updateVariantSchema,
  variantInputSchema,
  variantStatusSchema,
} from './products.schemas';
import * as productsService from './products.service';

export async function handleSearchProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const scheduleTypeRaw = req.query.scheduleType as string | undefined;
    const scheduleType =
      scheduleTypeRaw && Object.values(ScheduleType).includes(scheduleTypeRaw as ScheduleType)
        ? (scheduleTypeRaw as ScheduleType)
        : undefined;

    const result = await productsService.searchProducts(req.user!.companyId, {
      search: req.query.search ? String(req.query.search) : undefined,
      scheduleType,
      itemGroup: req.query.itemGroup ? String(req.query.itemGroup) : undefined,
      includeDiscontinued: req.query.includeDiscontinued === 'false' ? false : true,
      includeInactive: req.query.includeInactive === 'true',
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 25,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const product = await productsService.getProductById(
      req.user!.companyId,
      String(req.params.id),
    );
    res.json({ product });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const input = createProductSchema.parse(req.body);
    const product = await productsService.createProduct(
      req.user!.companyId,
      input,
      req.user!.role,
    );
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const input = updateProductSchema.parse(req.body);
    const product = await productsService.updateProduct(
      req.user!.companyId,
      String(req.params.id),
      input,
      req.user!.role,
    );
    res.json({ product });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const { scheduleType } = updateScheduleSchema.parse(req.body);
    const product = await productsService.updateProductSchedule(
      req.user!.companyId,
      String(req.params.id),
      scheduleType,
    );
    res.json({ product });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateProductStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const status = updateProductStatusSchema.parse(req.body);
    const product = await productsService.updateProductStatus(
      req.user!.companyId,
      String(req.params.id),
      status,
    );
    res.json({ product });
  } catch (err) {
    next(err);
  }
}

export async function handleAddVariant(req: Request, res: Response, next: NextFunction) {
  try {
    const input = variantInputSchema.parse(req.body);
    const variant = await productsService.addProductVariant(
      req.user!.companyId,
      String(req.params.id),
      input,
    );
    res.status(201).json({ variant });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateVariant(req: Request, res: Response, next: NextFunction) {
  try {
    const input = updateVariantSchema.parse(req.body);
    const variant = await productsService.updateProductVariant(
      req.user!.companyId,
      String(req.params.id),
      String(req.params.variantId),
      input,
    );
    res.json({ variant });
  } catch (err) {
    next(err);
  }
}

export async function handleToggleVariantStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { isActive } = variantStatusSchema.parse(req.body);
    const variant = await productsService.setVariantStatus(
      req.user!.companyId,
      String(req.params.id),
      String(req.params.variantId),
      isActive,
    );
    res.json({ variant });
  } catch (err) {
    next(err);
  }
}
