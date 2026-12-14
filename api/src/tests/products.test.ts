import { ScheduleType, SiteType, UserRole } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyStore, createMockPrisma, MockStore } from './helpers/mockPrisma';

let store: MockStore;
let mockPrisma: ReturnType<typeof createMockPrisma>;

vi.mock('../lib/prisma', () => ({
  get prisma() {
    return mockPrisma;
  },
}));

import { createApp } from '../app';
import { hashPassword } from '../lib/password';

describe('Item Master (Products & Pack Variants) API', () => {
  const app = createApp();
  let adminToken: string;
  let pharmacistToken: string;
  let staffToken: string;
  let medilifeToken: string;

  beforeEach(async () => {
    store = createEmptyStore();
    mockPrisma = createMockPrisma(store);
    const passwordHash = await hashPassword('StockRoom@2026');

    store.companies.push(
      {
        id: 'comp_gk',
        code: 'GKPHARM',
        name: 'Greenkettle Pharmacy Group',
        address: null,
        phone: null,
        email: null,
        gstin: null,
        drugLicenseNo: null,
        logoUrl: null,
        nearExpiryDaysDefault: 60,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'comp_ml',
        code: 'MEDILIFE',
        name: 'MediLife Chemists',
        address: null,
        phone: null,
        email: null,
        gstin: null,
        drugLicenseNo: null,
        logoUrl: null,
        nearExpiryDaysDefault: 60,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    );

    store.sites.push(
      {
        id: 'site_gk_cr',
        companyId: 'comp_gk',
        code: 'ST-COLLEGE',
        name: 'College Road Pharmacy',
        type: SiteType.STORE,
        address: null,
        phone: null,
        gstin: null,
        drugLicenseNo: null,
        is24Hours: false,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'site_ml_1',
        companyId: 'comp_ml',
        code: 'ML-MAIN',
        name: 'MediLife Store',
        type: SiteType.STORE,
        address: null,
        phone: null,
        gstin: null,
        drugLicenseNo: null,
        is24Hours: false,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    );

    store.users.push(
      {
        id: 'u_admin',
        companyId: 'comp_gk',
        email: 'admin@greenkettle.in',
        employeeCode: 'GK-001',
        fullName: 'Meera Kulkarni',
        phone: null,
        passwordHash,
        role: UserRole.ADMINISTRATOR,
        isActive: true,
        tokenVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'u_pharm',
        companyId: 'comp_gk',
        email: 'pharmacist@greenkettle.in',
        employeeCode: 'GK-003',
        fullName: 'Dr. Anita Deshpande',
        phone: null,
        passwordHash,
        role: UserRole.PHARMACIST,
        isActive: true,
        tokenVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'u_staff',
        companyId: 'comp_gk',
        email: 'staff.college@greenkettle.in',
        employeeCode: 'GK-005',
        fullName: 'Sneha Jadhav',
        phone: null,
        passwordHash,
        role: UserRole.STORE_STAFF,
        isActive: true,
        tokenVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'u_ml',
        companyId: 'comp_ml',
        email: 'admin@medilife.in',
        employeeCode: 'ML-001',
        fullName: 'Vikram Kulkarni',
        phone: null,
        passwordHash,
        role: UserRole.ADMINISTRATOR,
        isActive: true,
        tokenVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    );

    store.userSites.push(
      { id: 'us_1', companyId: 'comp_gk', userId: 'u_admin', siteId: 'site_gk_cr', createdAt: new Date() },
      { id: 'us_2', companyId: 'comp_gk', userId: 'u_pharm', siteId: 'site_gk_cr', createdAt: new Date() },
      { id: 'us_3', companyId: 'comp_gk', userId: 'u_staff', siteId: 'site_gk_cr', createdAt: new Date() },
      { id: 'us_4', companyId: 'comp_ml', userId: 'u_ml', siteId: 'site_ml_1', createdAt: new Date() },
    );

    adminToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'admin@greenkettle.in', password: 'StockRoom@2026' })
    ).body.token;
    pharmacistToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'pharmacist@greenkettle.in', password: 'StockRoom@2026' })
    ).body.token;
    staffToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'staff.college@greenkettle.in', password: 'StockRoom@2026' })
    ).body.token;
    medilifeToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'admin@medilife.in', password: 'StockRoom@2026' })
    ).body.token;
  });

  it('creates an item with multiple pack variants and searches by name, generic name, or barcode (R5, R6, R7)', async () => {
    const createRes = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Paracetamol 500mg Tablet',
        genericName: 'Acetaminophen',
        manufacturer: 'Cipla',
        form: 'Tablet',
        strength: '500mg',
        hsnCode: '30049099',
        baseUnit: 'tablet',
        variants: [
          {
            sku: 'PARA-10S',
            barcode: '8901234500017',
            packLabel: 'Strip of 10',
            unitsPerPack: 10,
            defaultCostPerPack: 9.2,
          },
          {
            sku: 'PARA-100B',
            barcode: '',
            packLabel: 'Box of 100',
            unitsPerPack: 100,
            defaultCostPerPack: 88,
          },
        ],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.product.variants).toHaveLength(2);
    // Empty barcode must normalize to null
    const boxVariant = createRes.body.product.variants.find((v: { sku: string }) => v.sku === 'PARA-100B');
    expect(boxVariant.barcode).toBeNull();

    // Search by generic name
    const byGeneric = await request(app)
      .get('/api/v1/products?search=acetaminophen')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(byGeneric.status).toBe(200);
    expect(byGeneric.body.items).toHaveLength(1);

    // Search by barcode
    const byBarcode = await request(app)
      .get('/api/v1/products?search=8901234500017')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(byBarcode.status).toBe(200);
    expect(byBarcode.body.items).toHaveLength(1);
  });

  it('enforces SKU and barcode uniqueness within company, while allowing same codes in another company', async () => {
    await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Amoxicillin 500mg',
        form: 'Capsule',
        baseUnit: 'capsule',
        variants: [{ sku: 'AMOX-10S', barcode: '8901234500154', packLabel: 'Strip of 10', unitsPerPack: 10 }],
      });

    // Duplicate barcode in same company -> 409
    const dupSameCompany = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Other Capsule',
        form: 'Capsule',
        baseUnit: 'capsule',
        variants: [{ sku: 'OTHER-10S', barcode: '8901234500154', packLabel: 'Strip of 10', unitsPerPack: 10 }],
      });
    expect(dupSameCompany.status).toBe(409);

    // Same SKU and barcode in MediLife -> allowed!
    const otherCompany = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${medilifeToken}`)
      .send({
        name: 'Amoxicillin 500mg (MediLife)',
        form: 'Capsule',
        baseUnit: 'capsule',
        variants: [{ sku: 'AMOX-10S', barcode: '8901234500154', packLabel: 'Strip of 10', unitsPerPack: 10 }],
      });
    expect(otherCompany.status).toBe(201);

    // Cross-company product GET -> 404 Not Found
    const crossGet = await request(app)
      .get(`/api/v1/products/${otherCompany.body.product.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(crossGet.status).toBe(404);
  });

  it('allows multiple items with blank barcodes without conflict', async () => {
    const first = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Cough Syrup 100ml',
        form: 'Syrup',
        baseUnit: 'bottle',
        variants: [{ sku: 'COUGH-100', barcode: '', packLabel: '100ml Bottle', unitsPerPack: 1 }],
      });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'ORS Powder 21.8g',
        form: 'Sachet',
        baseUnit: 'sachet',
        variants: [{ sku: 'ORS-1S', barcode: '', packLabel: 'Sachet', unitsPerPack: 1 }],
      });
    expect(second.status).toBe(201);
  });

  it('restricts marking items as Schedule H to Pharmacist role (BRD Section 6)', async () => {
    const created = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Azithromycin 500mg',
        form: 'Tablet',
        baseUnit: 'tablet',
        variants: [{ sku: 'AZI-500-5S', packLabel: 'Strip of 5', unitsPerPack: 5 }],
      });
    const productId = created.body.product.id;

    // Store staff & even Admin cannot use /schedule endpoint
    const staffAttempt = await request(app)
      .patch(`/api/v1/products/${productId}/schedule`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ scheduleType: ScheduleType.SCHEDULE_H });
    expect(staffAttempt.status).toBe(403);

    const adminAttempt = await request(app)
      .patch(`/api/v1/products/${productId}/schedule`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ scheduleType: ScheduleType.SCHEDULE_H });
    expect(adminAttempt.status).toBe(403);

    // Pharmacist succeeds
    const pharmSuccess = await request(app)
      .patch(`/api/v1/products/${productId}/schedule`)
      .set('Authorization', `Bearer ${pharmacistToken}`)
      .send({ scheduleType: ScheduleType.SCHEDULE_H });
    expect(pharmSuccess.status).toBe(200);
    expect(pharmSuccess.body.product.scheduleType).toBe('SCHEDULE_H');
  });

  it('marks an item discontinued without deleting it from history (BRD R8, Rule 10)', async () => {
    const created = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Legacy Tonic 200ml',
        form: 'Syrup',
        baseUnit: 'bottle',
        variants: [{ sku: 'TONIC-200', packLabel: '200ml Bottle', unitsPerPack: 1 }],
      });
    const productId = created.body.product.id;

    const discontinue = await request(app)
      .patch(`/api/v1/products/${productId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isDiscontinued: true });
    expect(discontinue.status).toBe(200);
    expect(discontinue.body.product.isDiscontinued).toBe(true);
    expect(discontinue.body.product.isActive).toBe(true);

    // Still accessible by ID and when browsing history, excluded when includeDiscontinued=false
    const byId = await request(app)
      .get(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(byId.status).toBe(200);

    const activeOnly = await request(app)
      .get('/api/v1/products?includeDiscontinued=false')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(activeOnly.body.items).toHaveLength(0);
  });
});
