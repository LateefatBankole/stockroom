import { SiteType, UserRole } from '@prisma/client';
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

describe('Organisation Module API (Multi-tenancy, Sites, Bins, Users & RBAC)', () => {
  const app = createApp();
  let gkAdminToken: string;
  let gkStoreManagerToken: string;
  let mlAdminToken: string;

  beforeEach(async () => {
    store = createEmptyStore();
    mockPrisma = createMockPrisma(store);
    const passwordHash = await hashPassword('StockRoom@2026');

    store.companies.push(
      {
        id: 'comp_gk',
        code: 'GKPHARM',
        name: 'Greenkettle Pharmacy Group',
        address: 'Satpur, Nashik',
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
        name: 'MediLife Chemists Pune',
        address: 'FC Road, Pune',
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
        id: 'site_gk_wh',
        companyId: 'comp_gk',
        code: 'WH-SATPUR',
        name: 'Satpur Central Warehouse',
        type: SiteType.WAREHOUSE,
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
        name: 'MediLife Main',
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
        id: 'user_gk_admin',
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
        id: 'user_gk_sm',
        companyId: 'comp_gk',
        email: 'manager.college@greenkettle.in',
        employeeCode: 'GK-004',
        fullName: 'Prakash Shinde',
        phone: null,
        passwordHash,
        role: UserRole.STORE_MANAGER,
        isActive: true,
        tokenVersion: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'user_ml_admin',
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
      { id: 'us_1', companyId: 'comp_gk', userId: 'user_gk_admin', siteId: 'site_gk_wh', createdAt: new Date() },
      { id: 'us_2', companyId: 'comp_gk', userId: 'user_gk_admin', siteId: 'site_gk_cr', createdAt: new Date() },
      { id: 'us_3', companyId: 'comp_gk', userId: 'user_gk_sm', siteId: 'site_gk_cr', createdAt: new Date() },
      { id: 'us_4', companyId: 'comp_ml', userId: 'user_ml_admin', siteId: 'site_ml_1', createdAt: new Date() },
    );

    gkAdminToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'admin@greenkettle.in', password: 'StockRoom@2026' })
    ).body.token;

    gkStoreManagerToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'manager.college@greenkettle.in', password: 'StockRoom@2026' })
    ).body.token;

    mlAdminToken = (
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'admin@medilife.in', password: 'StockRoom@2026' })
    ).body.token;
  });

  it('enforces multi-company isolation: another company returns 404 Not Found (Annexure A.2, Acceptance #1)', async () => {
    const sitesList = await request(app)
      .get('/api/v1/organisation/sites')
      .set('Authorization', `Bearer ${mlAdminToken}`);
    expect(sitesList.status).toBe(200);
    expect(sitesList.body.sites).toHaveLength(1);
    expect(sitesList.body.sites[0].code).toBe('ML-MAIN');

    // MediLife admin attempting to access Greenkettle's site or user MUST get 404
    const crossSite = await request(app)
      .get('/api/v1/organisation/sites/site_gk_wh')
      .set('Authorization', `Bearer ${mlAdminToken}`);
    expect(crossSite.status).toBe(404);

    const crossUser = await request(app)
      .get('/api/v1/organisation/users/user_gk_admin')
      .set('Authorization', `Bearer ${mlAdminToken}`);
    expect(crossUser.status).toBe(404);
  });

  it('creates sites and enforces Administrator role for site creation', async () => {
    const forbidden = await request(app)
      .post('/api/v1/organisation/sites')
      .set('Authorization', `Bearer ${gkStoreManagerToken}`)
      .send({ code: 'ST-CIDCO', name: 'CIDCO Store', type: 'STORE' });
    expect(forbidden.status).toBe(403);

    const created = await request(app)
      .post('/api/v1/organisation/sites')
      .set('Authorization', `Bearer ${gkAdminToken}`)
      .send({ code: 'st-cidco', name: 'CIDCO Store', type: 'STORE' });
    expect(created.status).toBe(201);
    expect(created.body.site.code).toBe('ST-CIDCO');
  });

  it('allows Store Manager to create bins at own site, but forbids creating bins at unassigned warehouse (BRD R2)', async () => {
    const ownSiteBin = await request(app)
      .post('/api/v1/organisation/sites/site_gk_cr/locations')
      .set('Authorization', `Bearer ${gkStoreManagerToken}`)
      .send({ code: 'RACK-1', name: 'Front Counter Rack', zone: 'OTC' });
    expect(ownSiteBin.status).toBe(201);

    const otherSiteBin = await request(app)
      .post('/api/v1/organisation/sites/site_gk_wh/locations')
      .set('Authorization', `Bearer ${gkStoreManagerToken}`)
      .send({ code: 'WH-Z1', name: 'Warehouse Zone 1' });
    expect(otherSiteBin.status).toBe(403);
  });

  it('creates a user with role & sites, prevents assigning cross-company sites, and switches off staff immediately (R4)', async () => {
    const badSiteUser = await request(app)
      .post('/api/v1/organisation/users')
      .set('Authorization', `Bearer ${gkAdminToken}`)
      .send({
        email: 'staff2@greenkettle.in',
        fullName: 'New Staff',
        password: 'Password123',
        role: 'STORE_STAFF',
        siteIds: ['site_ml_1'],
      });
    expect(badSiteUser.status).toBe(400);

    const createRes = await request(app)
      .post('/api/v1/organisation/users')
      .set('Authorization', `Bearer ${gkAdminToken}`)
      .send({
        email: 'staff2@greenkettle.in',
        fullName: 'Asha Pawar',
        password: 'Password123',
        role: 'STORE_STAFF',
        siteIds: ['site_gk_cr'],
      });
    expect(createRes.status).toBe(201);
    const createdUserId = createRes.body.user.id;

    // Login as new staff
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staff2@greenkettle.in', password: 'Password123' });
    expect(loginRes.status).toBe(200);
    const staffToken = loginRes.body.token;

    // Admin switches off the staff member
    const offRes = await request(app)
      .patch(`/api/v1/organisation/users/${createdUserId}/status`)
      .set('Authorization', `Bearer ${gkAdminToken}`)
      .send({ isActive: false });
    expect(offRes.status).toBe(200);
    expect(offRes.body.user.isActive).toBe(false);

    // Existing token is immediately rejected
    const blockedRes = await request(app)
      .get('/api/v1/organisation/sites')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(blockedRes.status).toBe(401);
  });
});
