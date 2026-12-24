export type SiteType = 'WAREHOUSE' | 'STORE';

export type UserRole =
  | 'ADMINISTRATOR'
  | 'WAREHOUSE_MANAGER'
  | 'PHARMACIST'
  | 'STORE_MANAGER'
  | 'STORE_STAFF'
  | 'VIEWER';

export type ScheduleType = 'NONE' | 'SCHEDULE_H' | 'SCHEDULE_H1';

export interface SiteSummary {
  id: string;
  code: string;
  name: string;
  type: SiteType;
  isActive: boolean;
}

export interface Site extends SiteSummary {
  companyId: string;
  address: string | null;
  phone: string | null;
  gstin: string | null;
  drugLicenseNo: string | null;
  is24Hours: boolean;
  _count?: {
    locations: number;
    userSites: number;
  };
}

export interface LocationBin {
  id: string;
  companyId: string;
  siteId: string;
  code: string;
  name: string;
  zone: string | null;
  isActive: boolean;
}

export interface Company {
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
}

export interface UserProfile {
  id: string;
  email: string;
  employeeCode: string | null;
  fullName: string;
  phone?: string | null;
  role: UserRole;
  companyId: string;
  companyName?: string;
  companyCode?: string;
  isActive?: boolean;
  sites: SiteSummary[];
}

export interface ProductVariant {
  id: string;
  companyId: string;
  productId: string;
  sku: string;
  barcode: string | null;
  packLabel: string;
  unitsPerPack: number;
  defaultCostPerPack: string | number | null;
  mrpPerPack: string | number | null;
  isDefaultPack: boolean;
  isActive: boolean;
}

export interface Product {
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
  variants: ProductVariant[];
}

export type RecallStatus = 'ACTIVE' | 'LIFTED';

export interface RecallSummary {
  id: string;
  recallNo: string;
  productId: string;
  batchNo: string;
  status: RecallStatus;
  reason: string;
  notes: string | null;
  createdAt: string;
  liftedAt: string | null;
  liftReason: string | null;
  product: {
    id: string;
    name: string;
    baseUnit: string;
  };
  createdBy?: {
    id: string;
    fullName: string;
    role: UserRole;
  };
  liftedBy?: {
    id: string;
    fullName: string;
    role: UserRole;
  } | null;
}

export interface RecallPullListItem {
  batchId: string;
  batchNo: string;
  expiryDate: string;
  productVariantId: string;
  sku: string;
  packLabel: string;
  unitsPerPack: number;
  quantityOnHand: number;
  packsOnHand: number;
}

export interface RecallPullListShop {
  siteId: string;
  siteCode: string;
  siteName: string;
  siteType: SiteType;
  totalUnits: number;
  items: RecallPullListItem[];
}

export interface RecallPullListVanLine {
  transferId: string;
  transferNo: string;
  fromSiteId: string;
  toSiteId: string;
  driverName: string | null;
  vehicleNo: string | null;
  dispatchedAt: string | null;
  batchId: string;
  batchNo: string;
  productVariantId: string;
  sku: string;
  quantity: number;
}

export interface RecallPullList {
  recall: {
    id: string;
    recallNo: string;
    status: RecallStatus;
    batchNo: string;
    reason: string;
    productId: string;
    productName: string;
    baseUnit: string;
    createdAt: string;
    liftedAt: string | null;
    liftReason: string | null;
  };
  shops: RecallPullListShop[];
  van: {
    totalUnits: number;
    lines: RecallPullListVanLine[];
  };
}
