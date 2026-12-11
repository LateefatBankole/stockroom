import { Prisma, ScheduleType, SiteType, UserRole } from '@prisma/client';
import { vi } from 'vitest';

export interface MockStore {
  companies: Array<{
    id: string;
    code: string;
    name: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    gstin: string | null;
    drugLicenseNo: string | null;
    logoUrl: string | null;
    nearExpiryDaysDefault: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }>;
  sites: Array<{
    id: string;
    companyId: string;
    code: string;
    name: string;
    type: SiteType;
    address: string | null;
    phone: string | null;
    gstin: string | null;
    drugLicenseNo: string | null;
    is24Hours: boolean;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }>;
  locations: Array<{
    id: string;
    companyId: string;
    siteId: string;
    code: string;
    name: string;
    zone: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }>;
  users: Array<{
    id: string;
    companyId: string;
    email: string;
    employeeCode: string | null;
    fullName: string;
    phone: string | null;
    passwordHash: string;
    role: UserRole;
    isActive: boolean;
    tokenVersion: number;
    createdAt: Date;
    updatedAt: Date;
  }>;
  userSites: Array<{
    id: string;
    companyId: string;
    userId: string;
    siteId: string;
    createdAt: Date;
  }>;
  products: Array<{
    id: string;
    companyId: string;
    name: string;
    genericName: string | null;
    manufacturer: string | null;
    form: string;
    strength: string | null;
    hsnCode: string | null;
    itemGroup: string | null;
    baseUnit: string;
    scheduleType: ScheduleType;
    isDiscontinued: boolean;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }>;
  productVariants: Array<{
    id: string;
    companyId: string;
    productId: string;
    sku: string;
    barcode: string | null;
    packLabel: string;
    unitsPerPack: number;
    defaultCostPerPack: Prisma.Decimal | null;
    mrpPerPack: Prisma.Decimal | null;
    isDefaultPack: boolean;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
  }>;
}

export function createEmptyStore(): MockStore {
  return {
    companies: [],
    sites: [],
    locations: [],
    users: [],
    userSites: [],
    products: [],
    productVariants: [],
  };
}

let seq = 1;
const nextId = (prefix: string) => `${prefix}_${seq++}`;

function p2002(target: string[]) {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '5.22.0',
    meta: { target },
  });
}

export function createMockPrisma(store: MockStore) {
  const prismaMock = {
    $queryRaw: vi.fn(async () => [{ '?column?': 1 }]),
    $disconnect: vi.fn(async () => undefined),
    $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),

    company: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; code?: string } }) => {
        return (
          store.companies.find(
            (c) => (where.id && c.id === where.id) || (where.code && c.code === where.code),
          ) ?? null
        );
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = store.companies.findIndex((c) => c.id === where.id);
        if (idx === -1) throw new Error('Company not found');
        store.companies[idx] = { ...store.companies[idx], ...data, updatedAt: new Date() };
        return store.companies[idx];
      }),
    },

    site: {
      findMany: vi.fn(
        async ({
          where,
          include,
        }: {
          where?: { companyId?: string; isActive?: boolean; id?: { in: string[] } };
          include?: unknown;
        } = {}) => {
          const rows = store.sites.filter((s) => {
            if (where?.companyId && s.companyId !== where.companyId) return false;
            if (where?.isActive !== undefined && s.isActive !== where.isActive) return false;
            if (where?.id?.in && !where.id.in.includes(s.id)) return false;
            return true;
          });
          if (!include) return rows;
          return rows.map((s) => ({
            ...s,
            _count: {
              locations: store.locations.filter((l) => l.siteId === s.id && l.isActive).length,
              userSites: store.userSites.filter((us) => us.siteId === s.id).length,
            },
          }));
        },
      ),
      findFirst: vi.fn(
        async ({
          where,
          include,
        }: {
          where: { id?: string; companyId?: string };
          include?: { locations?: boolean };
        }) => {
          const site =
            store.sites.find(
              (s) =>
                (!where.id || s.id === where.id) &&
                (!where.companyId || s.companyId === where.companyId),
            ) ?? null;
          if (!site) return null;
          if (include?.locations) {
            return {
              ...site,
              locations: store.locations.filter((l) => l.siteId === site.id),
            };
          }
          return site;
        },
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (
          store.sites.some(
            (s) => s.companyId === data.companyId && s.code === data.code,
          )
        ) {
          throw p2002(['companyId', 'code']);
        }
        const row = {
          id: nextId('site'),
          companyId: String(data.companyId),
          code: String(data.code),
          name: String(data.name),
          type: data.type as SiteType,
          address: (data.address as string | null) ?? null,
          phone: (data.phone as string | null) ?? null,
          gstin: (data.gstin as string | null) ?? null,
          drugLicenseNo: (data.drugLicenseNo as string | null) ?? null,
          is24Hours: Boolean(data.is24Hours ?? false),
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.sites.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = store.sites.findIndex((s) => s.id === where.id);
        if (idx === -1) throw new Error('Site not found');
        store.sites[idx] = { ...store.sites[idx], ...data, updatedAt: new Date() };
        return store.sites[idx];
      }),
    },

    location: {
      findMany: vi.fn(
        async ({ where }: { where: { companyId?: string; siteId?: string; isActive?: boolean } }) => {
          return store.locations.filter((l) => {
            if (where.companyId && l.companyId !== where.companyId) return false;
            if (where.siteId && l.siteId !== where.siteId) return false;
            if (where.isActive !== undefined && l.isActive !== where.isActive) return false;
            return true;
          });
        },
      ),
      findFirst: vi.fn(async ({ where }: { where: { id?: string; companyId?: string } }) => {
        return (
          store.locations.find(
            (l) =>
              (!where.id || l.id === where.id) &&
              (!where.companyId || l.companyId === where.companyId),
          ) ?? null
        );
      }),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (
          store.locations.some((l) => l.siteId === data.siteId && l.code === data.code)
        ) {
          throw p2002(['siteId', 'code']);
        }
        const row = {
          id: nextId('loc'),
          companyId: String(data.companyId),
          siteId: String(data.siteId),
          code: String(data.code),
          name: String(data.name),
          zone: (data.zone as string | null) ?? null,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.locations.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = store.locations.findIndex((l) => l.id === where.id);
        if (idx === -1) throw new Error('Location not found');
        store.locations[idx] = { ...store.locations[idx], ...data, updatedAt: new Date() };
        return store.locations[idx];
      }),
    },

    user: {
      findUnique: vi.fn(
        async ({
          where,
          include,
        }: {
          where: { id?: string; email?: string };
          include?: { company?: unknown; userSites?: unknown };
        }) => {
          const user =
            store.users.find(
              (u) => (where.id && u.id === where.id) || (where.email && u.email === where.email),
            ) ?? null;
          if (!user) return null;
          if (!include) return user;
          const company = store.companies.find((c) => c.id === user.companyId)!;
          const userSites = store.userSites
            .filter((us) => us.userId === user.id)
            .map((us) => ({
              ...us,
              site: store.sites.find((s) => s.id === us.siteId)!,
            }));
          return { ...user, company, userSites };
        },
      ),
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { id?: string; companyId?: string; isActive?: boolean };
        }) => {
          const user =
            store.users.find(
              (u) =>
                (!where.id || u.id === where.id) &&
                (!where.companyId || u.companyId === where.companyId) &&
                (where.isActive === undefined || u.isActive === where.isActive),
            ) ?? null;
          if (!user) return null;
          const company = store.companies.find((c) => c.id === user.companyId)!;
          const userSites = store.userSites
            .filter((us) => us.userId === user.id)
            .map((us) => ({
              ...us,
              site: store.sites.find((s) => s.id === us.siteId)!,
            }));
          return { ...user, company, userSites };
        },
      ),
      findMany: vi.fn(
        async ({ where }: { where: { companyId?: string; isActive?: boolean } }) => {
          return store.users
            .filter(
              (u) =>
                (!where.companyId || u.companyId === where.companyId) &&
                (where.isActive === undefined || u.isActive === where.isActive),
            )
            .map((u) => ({
              ...u,
              userSites: store.userSites
                .filter((us) => us.userId === u.id)
                .map((us) => ({
                  ...us,
                  site: store.sites.find((s) => s.id === us.siteId)!,
                })),
            }));
        },
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            companyId: string;
            email: string;
            employeeCode: string | null;
            fullName: string;
            phone: string | null;
            passwordHash: string;
            role: UserRole;
            userSites: { create: Array<{ companyId: string; siteId: string }> };
          };
        }) => {
          if (store.users.some((u) => u.email === data.email)) {
            throw p2002(['email']);
          }
          const user = {
            id: nextId('user'),
            companyId: data.companyId,
            email: data.email,
            employeeCode: data.employeeCode,
            fullName: data.fullName,
            phone: data.phone,
            passwordHash: data.passwordHash,
            role: data.role,
            isActive: true,
            tokenVersion: 1,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          store.users.push(user);
          for (const us of data.userSites.create) {
            store.userSites.push({
              id: nextId('us'),
              companyId: us.companyId,
              userId: user.id,
              siteId: us.siteId,
              createdAt: new Date(),
            });
          }
          return {
            ...user,
            userSites: store.userSites
              .filter((us) => us.userId === user.id)
              .map((us) => ({
                ...us,
                site: store.sites.find((s) => s.id === us.siteId)!,
              })),
          };
        },
      ),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = store.users.findIndex((u) => u.id === where.id);
        if (idx === -1) throw new Error('User not found');
        const next = { ...store.users[idx] };
        for (const [k, v] of Object.entries(data)) {
          if (k === 'tokenVersion' && typeof v === 'object' && v !== null && 'increment' in v) {
            next.tokenVersion += Number((v as { increment: number }).increment);
          } else {
            (next as Record<string, unknown>)[k] = v;
          }
        }
        next.updatedAt = new Date();
        store.users[idx] = next;
        return {
          ...next,
          userSites: store.userSites
            .filter((us) => us.userId === next.id)
            .map((us) => ({
              ...us,
              site: store.sites.find((s) => s.id === us.siteId)!,
            })),
        };
      }),
    },

    userSite: {
      deleteMany: vi.fn(async ({ where }: { where: { userId: string; companyId: string } }) => {
        store.userSites = store.userSites.filter(
          (us) => !(us.userId === where.userId && us.companyId === where.companyId),
        );
      }),
      createMany: vi.fn(
        async ({ data }: { data: Array<{ companyId: string; userId: string; siteId: string }> }) => {
          for (const d of data) {
            store.userSites.push({ id: nextId('us'), ...d, createdAt: new Date() });
          }
        },
      ),
    },

    product: {
      findMany: vi.fn(
        async ({
          where,
          skip = 0,
          take = 25,
        }: {
          where: {
            companyId: string;
            isActive?: boolean;
            isDiscontinued?: boolean;
            scheduleType?: ScheduleType;
            itemGroup?: { equals: string };
            OR?: Array<Record<string, unknown>>;
          };
          skip?: number;
          take?: number;
        }) => {
          const filtered = filterProducts(store, where);
          return filtered.slice(skip, skip + take).map((p) => ({
            ...p,
            variants: store.productVariants.filter((v) => v.productId === p.id),
          }));
        },
      ),
      count: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        return filterProducts(store, where as never).length;
      }),
      findFirst: vi.fn(async ({ where }: { where: { id: string; companyId: string } }) => {
        const p =
          store.products.find(
            (prod) => prod.id === where.id && prod.companyId === where.companyId,
          ) ?? null;
        if (!p) return null;
        return {
          ...p,
          variants: store.productVariants.filter((v) => v.productId === p.id),
        };
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            companyId: string;
            name: string;
            genericName: string | null;
            manufacturer: string | null;
            form: string;
            strength: string | null;
            hsnCode: string | null;
            itemGroup: string | null;
            baseUnit: string;
            scheduleType: ScheduleType;
            variants: { create: Array<Record<string, unknown>> };
          };
        }) => {
          for (const v of data.variants.create) {
            assertUniqueVariant(store, data.companyId, String(v.sku), (v.barcode as string | null) ?? null);
          }

          const product = {
            id: nextId('prod'),
            companyId: data.companyId,
            name: data.name,
            genericName: data.genericName,
            manufacturer: data.manufacturer,
            form: data.form,
            strength: data.strength,
            hsnCode: data.hsnCode,
            itemGroup: data.itemGroup,
            baseUnit: data.baseUnit,
            scheduleType: data.scheduleType,
            isDiscontinued: false,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          store.products.push(product);

          const createdVariants = data.variants.create.map((v) => {
            const variant = {
              id: nextId('var'),
              companyId: data.companyId,
              productId: product.id,
              sku: String(v.sku),
              barcode: (v.barcode as string | null) ?? null,
              packLabel: String(v.packLabel),
              unitsPerPack: Number(v.unitsPerPack),
              defaultCostPerPack:
                v.defaultCostPerPack != null ? new Prisma.Decimal(Number(v.defaultCostPerPack)) : null,
              mrpPerPack: v.mrpPerPack != null ? new Prisma.Decimal(Number(v.mrpPerPack)) : null,
              isDefaultPack: Boolean(v.isDefaultPack),
              isActive: true,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            store.productVariants.push(variant);
            return variant;
          });

          return { ...product, variants: createdVariants };
        },
      ),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = store.products.findIndex((p) => p.id === where.id);
        if (idx === -1) throw new Error('Product not found');
        store.products[idx] = { ...store.products[idx], ...data, updatedAt: new Date() };
        const p = store.products[idx];
        return {
          ...p,
          variants: store.productVariants.filter((v) => v.productId === p.id),
        };
      }),
    },

    productVariant: {
      findFirst: vi.fn(
        async ({ where }: { where: { id: string; productId: string; companyId: string } }) => {
          return (
            store.productVariants.find(
              (v) =>
                v.id === where.id &&
                v.productId === where.productId &&
                v.companyId === where.companyId,
            ) ?? null
          );
        },
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const companyId = String(data.companyId);
        const sku = String(data.sku);
        const barcode = (data.barcode as string | null) ?? null;
        assertUniqueVariant(store, companyId, sku, barcode);

        const variant = {
          id: nextId('var'),
          companyId,
          productId: String(data.productId),
          sku,
          barcode,
          packLabel: String(data.packLabel),
          unitsPerPack: Number(data.unitsPerPack),
          defaultCostPerPack:
            data.defaultCostPerPack != null
              ? new Prisma.Decimal(Number(data.defaultCostPerPack))
              : null,
          mrpPerPack: data.mrpPerPack != null ? new Prisma.Decimal(Number(data.mrpPerPack)) : null,
          isDefaultPack: Boolean(data.isDefaultPack),
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        store.productVariants.push(variant);
        return variant;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const idx = store.productVariants.findIndex((v) => v.id === where.id);
        if (idx === -1) throw new Error('Variant not found');
        const current = store.productVariants[idx];
        const nextSku = data.sku !== undefined ? String(data.sku) : current.sku;
        const nextBarcode =
          data.barcode !== undefined ? (data.barcode as string | null) : current.barcode;
        assertUniqueVariant(store, current.companyId, nextSku, nextBarcode, current.id);
        store.productVariants[idx] = { ...current, ...data, updatedAt: new Date() };
        return store.productVariants[idx];
      }),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { productId: string; companyId: string; id?: { not: string } };
          data: Record<string, unknown>;
        }) => {
          for (let i = 0; i < store.productVariants.length; i++) {
            const v = store.productVariants[i];
            if (
              v.productId === where.productId &&
              v.companyId === where.companyId &&
              (!where.id?.not || v.id !== where.id.not)
            ) {
              store.productVariants[i] = { ...v, ...data };
            }
          }
        },
      ),
    },
  };

  return prismaMock;
}

function assertUniqueVariant(
  store: MockStore,
  companyId: string,
  sku: string,
  barcode: string | null,
  ignoreVariantId?: string,
) {
  if (
    store.productVariants.some(
      (v) => v.companyId === companyId && v.sku === sku && v.id !== ignoreVariantId,
    )
  ) {
    throw p2002(['companyId', 'sku']);
  }
  if (
    barcode &&
    store.productVariants.some(
      (v) => v.companyId === companyId && v.barcode === barcode && v.id !== ignoreVariantId,
    )
  ) {
    throw p2002(['companyId', 'barcode']);
  }
}

function filterProducts(
  store: MockStore,
  where: {
    companyId: string;
    isActive?: boolean;
    isDiscontinued?: boolean;
    scheduleType?: ScheduleType;
    itemGroup?: { equals: string };
    OR?: Array<{
      name?: { contains: string };
      genericName?: { contains: string };
      manufacturer?: { contains: string };
      variants?: {
        some: {
          OR: Array<{ sku?: { contains: string }; barcode?: { contains: string } }>;
        };
      };
    }>;
  },
) {
  return store.products.filter((p) => {
    if (p.companyId !== where.companyId) return false;
    if (where.isActive !== undefined && p.isActive !== where.isActive) return false;
    if (where.isDiscontinued !== undefined && p.isDiscontinued !== where.isDiscontinued) {
      return false;
    }
    if (where.scheduleType && p.scheduleType !== where.scheduleType) return false;
    if (
      where.itemGroup &&
      (p.itemGroup ?? '').toLowerCase() !== where.itemGroup.equals.toLowerCase()
    ) {
      return false;
    }
    if (where.OR && where.OR.length > 0) {
      const term = (where.OR[0].name?.contains ?? '').toLowerCase();
      const variants = store.productVariants.filter((v) => v.productId === p.id && v.isActive);
      const matchesProduct =
        p.name.toLowerCase().includes(term) ||
        (p.genericName ?? '').toLowerCase().includes(term) ||
        (p.manufacturer ?? '').toLowerCase().includes(term);
      const matchesVariant = variants.some(
        (v) =>
          v.sku.toLowerCase().includes(term) ||
          (v.barcode ?? '').toLowerCase().includes(term),
      );
      if (!matchesProduct && !matchesVariant) return false;
    }
    return true;
  });
}
