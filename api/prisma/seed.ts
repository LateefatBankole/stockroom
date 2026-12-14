import { PrismaClient, ScheduleType, SiteType, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('StockRoom@2026', 10);

  // 1. Primary Client: Greenkettle Pharmacy Group, Nashik
  const greenkettle = await prisma.company.upsert({
    where: { code: 'GKPHARM' },
    update: {
      name: 'Greenkettle Pharmacy Group',
      address: 'Plot 14, Satpur MIDC, Nashik, Maharashtra 422007',
      phone: '+91-253-2351000',
      email: 'ops@greenkettle.in',
      gstin: '27AABCG1234F1Z5',
      drugLicenseNo: 'MH-NSK-20B-10421 / MH-NSK-21B-10422',
      nearExpiryDaysDefault: 60,
      isActive: true,
    },
    create: {
      code: 'GKPHARM',
      name: 'Greenkettle Pharmacy Group',
      address: 'Plot 14, Satpur MIDC, Nashik, Maharashtra 422007',
      phone: '+91-253-2351000',
      email: 'ops@greenkettle.in',
      gstin: '27AABCG1234F1Z5',
      drugLicenseNo: 'MH-NSK-20B-10421 / MH-NSK-21B-10422',
      nearExpiryDaysDefault: 60,
    },
  });

  const siteDefinitions: Array<{
    code: string;
    name: string;
    type: SiteType;
    address: string;
    is24Hours?: boolean;
  }> = [
    {
      code: 'WH-SATPUR',
      name: 'Satpur Central Warehouse',
      type: SiteType.WAREHOUSE,
      address: 'Plot 14, Satpur MIDC, Nashik 422007',
    },
    {
      code: 'ST-COLLEGE',
      name: 'College Road Pharmacy',
      type: SiteType.STORE,
      address: 'Shop 4, Kulkarni Baug, College Road, Nashik 422005',
    },
    {
      code: 'ST-NASHIKRD',
      name: 'Nashik Road 24h Pharmacy',
      type: SiteType.STORE,
      address: 'Near Bitco Point, Nashik Road, Nashik 422101',
      is24Hours: true,
    },
    {
      code: 'ST-GANGAPUR',
      name: 'Gangapur Road Pharmacy',
      type: SiteType.STORE,
      address: 'Serene Meadows Corner, Gangapur Road, Nashik 422013',
    },
    {
      code: 'ST-CIDCO',
      name: 'CIDCO Pharmacy',
      type: SiteType.STORE,
      address: 'Trimurti Chowk, New Nashik (CIDCO), Nashik 422008',
    },
    {
      code: 'ST-PANCHAVATI',
      name: 'Panchavati Pharmacy',
      type: SiteType.STORE,
      address: 'Nimani Bus Stand Road, Panchavati, Nashik 422003',
    },
    {
      code: 'ST-INDIRA',
      name: 'Indira Nagar Pharmacy',
      type: SiteType.STORE,
      address: 'Jogging Track Road, Indira Nagar, Nashik 422009',
    },
  ];

  const sitesByCode = new Map<string, string>();
  for (const s of siteDefinitions) {
    const site = await prisma.site.upsert({
      where: { companyId_code: { companyId: greenkettle.id, code: s.code } },
      update: {
        name: s.name,
        type: s.type,
        address: s.address,
        is24Hours: s.is24Hours ?? false,
        isActive: true,
      },
      create: {
        companyId: greenkettle.id,
        code: s.code,
        name: s.name,
        type: s.type,
        address: s.address,
        is24Hours: s.is24Hours ?? false,
      },
    });
    sitesByCode.set(s.code, site.id);
  }

  // Seed default racks/bins for Satpur Warehouse and College Road Pharmacy
  const locationsToSeed = [
    { siteCode: 'WH-SATPUR', code: 'WH-A1', name: 'Bulk Rack A1', zone: 'General' },
    { siteCode: 'WH-SATPUR', code: 'WH-B1', name: 'Bulk Rack B1', zone: 'Antibiotics' },
    { siteCode: 'WH-SATPUR', code: 'WH-COLD', name: 'Cold Room 2-8C', zone: 'Cold Storage' },
    { siteCode: 'WH-SATPUR', code: 'WH-SCHH', name: 'Schedule H Cage', zone: 'Schedule H' },
    { siteCode: 'ST-COLLEGE', code: 'CR-FRONT', name: 'Counter Rack 1', zone: 'OTC' },
    { siteCode: 'ST-COLLEGE', code: 'CR-SCHH', name: 'Pharmacist Cabinet', zone: 'Schedule H' },
  ];

  for (const loc of locationsToSeed) {
    const siteId = sitesByCode.get(loc.siteCode)!;
    await prisma.location.upsert({
      where: { siteId_code: { siteId, code: loc.code } },
      update: { name: loc.name, zone: loc.zone, isActive: true },
      create: {
        companyId: greenkettle.id,
        siteId,
        code: loc.code,
        name: loc.name,
        zone: loc.zone,
      },
    });
  }

  // Seed one test login per role (Annexure A.4)
  const allSiteIds = Array.from(sitesByCode.values());
  const usersToSeed: Array<{
    email: string;
    employeeCode: string;
    fullName: string;
    role: UserRole;
    siteCodes: string[];
  }> = [
    {
      email: 'admin@greenkettle.in',
      employeeCode: 'GK-001',
      fullName: 'Meera Kulkarni',
      role: UserRole.ADMINISTRATOR,
      siteCodes: siteDefinitions.map((s) => s.code),
    },
    {
      email: 'warehouse@greenkettle.in',
      employeeCode: 'GK-002',
      fullName: 'Suresh Patil',
      role: UserRole.WAREHOUSE_MANAGER,
      siteCodes: ['WH-SATPUR'],
    },
    {
      email: 'pharmacist@greenkettle.in',
      employeeCode: 'GK-003',
      fullName: 'Dr. Anita Deshpande',
      role: UserRole.PHARMACIST,
      siteCodes: ['WH-SATPUR', 'ST-COLLEGE'],
    },
    {
      email: 'manager.college@greenkettle.in',
      employeeCode: 'GK-004',
      fullName: 'Prakash Shinde',
      role: UserRole.STORE_MANAGER,
      siteCodes: ['ST-COLLEGE'],
    },
    {
      email: 'staff.college@greenkettle.in',
      employeeCode: 'GK-005',
      fullName: 'Sneha Jadhav',
      role: UserRole.STORE_STAFF,
      siteCodes: ['ST-COLLEGE'],
    },
    {
      email: 'accounts@greenkettle.in',
      employeeCode: 'GK-006',
      fullName: 'Rohit Joshi',
      role: UserRole.VIEWER,
      siteCodes: siteDefinitions.map((s) => s.code),
    },
  ];

  for (const u of usersToSeed) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {
        fullName: u.fullName,
        role: u.role,
        isActive: true,
      },
      create: {
        companyId: greenkettle.id,
        email: u.email,
        employeeCode: u.employeeCode,
        fullName: u.fullName,
        passwordHash,
        role: u.role,
      },
    });

    const targetSiteIds = u.siteCodes.length ? u.siteCodes.map((c) => sitesByCode.get(c)!) : allSiteIds;
    for (const siteId of targetSiteIds) {
      await prisma.userSite.upsert({
        where: { userId_siteId: { userId: user.id, siteId } },
        update: {},
        create: {
          companyId: greenkettle.id,
          userId: user.id,
          siteId,
        },
      });
    }
  }

  // Seed representative Item Master records with Pack Variants
  const productsToSeed = [
    {
      name: 'Paracetamol 500mg Tablet',
      genericName: 'Paracetamol',
      manufacturer: 'Cipla Ltd',
      form: 'Tablet',
      strength: '500mg',
      hsnCode: '30049099',
      itemGroup: 'Analgesics',
      baseUnit: 'tablet',
      scheduleType: ScheduleType.NONE,
      variants: [
        {
          sku: 'PARA-500-10S',
          barcode: '8901234500017',
          packLabel: 'Strip of 10',
          unitsPerPack: 10,
          defaultCostPerPack: '9.20',
          mrpPerPack: '15.00',
          isDefaultPack: true,
        },
        {
          sku: 'PARA-500-100B',
          barcode: '8901234500018',
          packLabel: 'Box of 100',
          unitsPerPack: 100,
          defaultCostPerPack: '88.00',
          mrpPerPack: '145.00',
          isDefaultPack: false,
        },
      ],
    },
    {
      name: 'Amoxicillin 500mg Capsule',
      genericName: 'Amoxicillin',
      manufacturer: 'Sun Pharma',
      form: 'Capsule',
      strength: '500mg',
      hsnCode: '30041020',
      itemGroup: 'Antibiotics',
      baseUnit: 'capsule',
      scheduleType: ScheduleType.SCHEDULE_H,
      variants: [
        {
          sku: 'AMOX-500-10S',
          barcode: '8901234500154',
          packLabel: 'Strip of 10',
          unitsPerPack: 10,
          defaultCostPerPack: '61.00',
          mrpPerPack: '89.00',
          isDefaultPack: true,
        },
      ],
    },
    {
      name: 'Cough Syrup 100ml',
      genericName: 'Dextromethorphan + Chlorpheniramine',
      manufacturer: 'Glenmark',
      form: 'Syrup',
      strength: '100ml',
      hsnCode: '30049039',
      itemGroup: 'Respiratory',
      baseUnit: 'bottle',
      scheduleType: ScheduleType.SCHEDULE_H,
      variants: [
        {
          sku: 'COUGH-100ML',
          barcode: null,
          packLabel: '100ml Bottle',
          unitsPerPack: 1,
          defaultCostPerPack: '54.00',
          mrpPerPack: '85.00',
          isDefaultPack: true,
        },
      ],
    },
    {
      name: 'ORS Powder Orange 21.8g',
      genericName: 'Oral Rehydration Salts',
      manufacturer: 'FDC Limited',
      form: 'Sachet',
      strength: '21.8g',
      hsnCode: '30049099',
      itemGroup: 'Electrolytes',
      baseUnit: 'sachet',
      scheduleType: ScheduleType.NONE,
      variants: [
        {
          sku: 'ORS-218-1S',
          barcode: null,
          packLabel: 'Single Sachet',
          unitsPerPack: 1,
          defaultCostPerPack: '18.00',
          mrpPerPack: '24.00',
          isDefaultPack: true,
        },
        {
          sku: 'ORS-218-20B',
          barcode: '8901234500299',
          packLabel: 'Box of 20 Sachets',
          unitsPerPack: 20,
          defaultCostPerPack: '340.00',
          mrpPerPack: '480.00',
          isDefaultPack: false,
        },
      ],
    },
  ];

  for (const p of productsToSeed) {
    const existingVariant = await prisma.productVariant.findUnique({
      where: { companyId_sku: { companyId: greenkettle.id, sku: p.variants[0].sku } },
    });

    if (!existingVariant) {
      await prisma.product.create({
        data: {
          companyId: greenkettle.id,
          name: p.name,
          genericName: p.genericName,
          manufacturer: p.manufacturer,
          form: p.form,
          strength: p.strength,
          hsnCode: p.hsnCode,
          itemGroup: p.itemGroup,
          baseUnit: p.baseUnit,
          scheduleType: p.scheduleType,
          variants: {
            create: p.variants.map((v) => ({
              companyId: greenkettle.id,
              sku: v.sku,
              barcode: v.barcode,
              packLabel: v.packLabel,
              unitsPerPack: v.unitsPerPack,
              defaultCostPerPack: v.defaultCostPerPack,
              mrpPerPack: v.mrpPerPack,
              isDefaultPack: v.isDefaultPack,
            })),
          },
        },
      });
    }
  }

  // 2. Second Company for multi-tenancy isolation verification (Annexure A.2 & Acceptance #1)
  const medilife = await prisma.company.upsert({
    where: { code: 'MEDILIFE' },
    update: { name: 'MediLife Chemists Pune', isActive: true },
    create: {
      code: 'MEDILIFE',
      name: 'MediLife Chemists Pune',
      address: 'FC Road, Pune 411004',
      nearExpiryDaysDefault: 60,
    },
  });

  const medilifeSite = await prisma.site.upsert({
    where: { companyId_code: { companyId: medilife.id, code: 'ML-MAIN' } },
    update: {},
    create: {
      companyId: medilife.id,
      code: 'ML-MAIN',
      name: 'MediLife Flagship Store',
      type: SiteType.STORE,
    },
  });

  const medilifeUser = await prisma.user.upsert({
    where: { email: 'admin@medilife.in' },
    update: {},
    create: {
      companyId: medilife.id,
      email: 'admin@medilife.in',
      employeeCode: 'ML-001',
      fullName: 'Vikram Kulkarni (MediLife)',
      passwordHash,
      role: UserRole.ADMINISTRATOR,
    },
  });

  await prisma.userSite.upsert({
    where: { userId_siteId: { userId: medilifeUser.id, siteId: medilifeSite.id } },
    update: {},
    create: {
      companyId: medilife.id,
      userId: medilifeUser.id,
      siteId: medilifeSite.id,
    },
  });

  const medilifeVariant = await prisma.productVariant.findUnique({
    where: { companyId_sku: { companyId: medilife.id, sku: 'PARA-500-10S' } },
  });
  if (!medilifeVariant) {
    await prisma.product.create({
      data: {
        companyId: medilife.id,
        name: 'Paracetamol 500mg Tablet (MediLife)',
        genericName: 'Paracetamol',
        manufacturer: 'Cipla Ltd',
        form: 'Tablet',
        strength: '500mg',
        baseUnit: 'tablet',
        variants: {
          create: [
            {
              companyId: medilife.id,
              sku: 'PARA-500-10S',
              barcode: '8901234500017',
              packLabel: 'Strip of 10',
              unitsPerPack: 10,
              isDefaultPack: true,
            },
          ],
        },
      },
    });
  }

  console.log('Seeded Greenkettle Pharmacy Group and MediLife Chemists successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
