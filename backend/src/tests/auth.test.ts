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

describe('Auth & Health API', () => {
  const app = createApp();

  beforeEach(async () => {
    store = createEmptyStore();
    mockPrisma = createMockPrisma(store);

    store.companies.push({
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
    });

    store.sites.push({
      id: 'site_wh',
      companyId: 'comp_gk',
      code: 'WH-SATPUR',
      name: 'Satpur Warehouse',
      type: SiteType.WAREHOUSE,
      address: null,
      phone: null,
      gstin: null,
      drugLicenseNo: null,
      is24Hours: false,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const passwordHash = await hashPassword('StockRoom@2026');
    store.users.push({
      id: 'user_admin',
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
    });
    store.userSites.push({
      id: 'us_1',
      companyId: 'comp_gk',
      userId: 'user_admin',
      siteId: 'site_wh',
      createdAt: new Date(),
    });
  });

  it('GET /api/v1/health returns ok status', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('POST /api/v1/auth/login returns JWT and user profile with sites', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@greenkettle.in',
      password: 'StockRoom@2026',
    });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe('admin@greenkettle.in');
    expect(res.body.user.role).toBe('ADMINISTRATOR');
    expect(res.body.user.sites).toHaveLength(1);
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('rejects deactivated user login and invalidates existing sessions immediately (BRD R4)', async () => {
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@greenkettle.in',
      password: 'StockRoom@2026',
    });
    const token = loginRes.body.token;

    // Deactivate user (simulate same-day switch off)
    store.users[0].isActive = false;
    store.users[0].tokenVersion += 1;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(401);

    const retryLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@greenkettle.in',
      password: 'StockRoom@2026',
    });
    expect(retryLogin.status).toBe(401);
  });
});
