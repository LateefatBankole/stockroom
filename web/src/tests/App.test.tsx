import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setAuthToken } from '../api/client';
import { App } from '../App';

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('StockRoom Frontend UI', () => {
  beforeEach(() => {
    localStorage.clear();
    setAuthToken(null);
    vi.restoreAllMocks();
  });

  it('renders Sign In page and quick-fill role buttons when unauthenticated', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: /StockRoom Sign In/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Admin \(Meera\)/i }));
    expect(screen.getByLabelText(/Email/i)).toHaveValue('admin@greenkettle.in');
  });

  it('signs in as Pharmacist and navigates Overview, Item Master, and Organisation', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/login')) {
        return jsonResponse({
          token: 'test-jwt-token',
          user: {
            id: 'u_pharm',
            email: 'pharmacist@greenkettle.in',
            employeeCode: 'GK-003',
            fullName: 'Dr. Anita Deshpande',
            role: 'PHARMACIST',
            companyId: 'comp_gk',
            companyName: 'Greenkettle Pharmacy Group',
            sites: [
              { id: 'site_1', code: 'ST-COLLEGE', name: 'College Road Pharmacy', type: 'STORE', isActive: true },
            ],
          },
        });
      }
      if (url.endsWith('/auth/me')) {
        return jsonResponse({
          user: {
            id: 'u_pharm',
            email: 'pharmacist@greenkettle.in',
            employeeCode: 'GK-003',
            fullName: 'Dr. Anita Deshpande',
            role: 'PHARMACIST',
            companyId: 'comp_gk',
            companyName: 'Greenkettle Pharmacy Group',
            sites: [
              { id: 'site_1', code: 'ST-COLLEGE', name: 'College Road Pharmacy', type: 'STORE', isActive: true },
            ],
          },
        });
      }
      if (url.includes('/organisation/sites')) {
        return jsonResponse({
          sites: [
            {
              id: 'site_1',
              companyId: 'comp_gk',
              code: 'ST-COLLEGE',
              name: 'College Road Pharmacy',
              type: 'STORE',
              address: 'College Road, Nashik',
              phone: null,
              gstin: null,
              drugLicenseNo: null,
              is24Hours: false,
              isActive: true,
            },
          ],
        });
      }
      if (url.includes('/organisation/users')) {
        return jsonResponse({
          users: [
            {
              id: 'u_pharm',
              email: 'pharmacist@greenkettle.in',
              employeeCode: 'GK-003',
              fullName: 'Dr. Anita Deshpande',
              role: 'PHARMACIST',
              companyId: 'comp_gk',
              isActive: true,
              sites: [
                { id: 'site_1', code: 'ST-COLLEGE', name: 'College Road Pharmacy', type: 'STORE', isActive: true },
              ],
            },
          ],
        });
      }
      if (url.includes('/organisation/company')) {
        return jsonResponse({
          company: {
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
          },
        });
      }
      if (url.includes('/products')) {
        return jsonResponse({
          items: [
            {
              id: 'prod_1',
              companyId: 'comp_gk',
              name: 'Amoxicillin 500mg Capsule',
              genericName: 'Amoxicillin',
              manufacturer: 'Sun Pharma',
              form: 'Capsule',
              strength: '500mg',
              hsnCode: '30041020',
              itemGroup: 'Antibiotics',
              baseUnit: 'capsule',
              scheduleType: 'SCHEDULE_H',
              isDiscontinued: false,
              isActive: true,
              variants: [
                {
                  id: 'var_1',
                  companyId: 'comp_gk',
                  productId: 'prod_1',
                  sku: 'AMOX-500-10S',
                  barcode: '8901234500154',
                  packLabel: 'Strip of 10',
                  unitsPerPack: 10,
                  defaultCostPerPack: '61.00',
                  mrpPerPack: '89.00',
                  isDefaultPack: true,
                  isActive: true,
                },
              ],
            },
          ],
          total: 1,
        });
      }
      return jsonResponse({});
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Pharmacist \(Dr\. Anita\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome, Dr\. Anita Deshpande/i)).toBeInTheDocument();
    });

    // Navigate to Item Master
    fireEvent.click(screen.getByRole('button', { name: /^Items$/i }));
    await waitFor(() => {
      expect(screen.getByText(/Amoxicillin 500mg Capsule/i)).toBeInTheDocument();
      expect(screen.getByText(/Sch\. H/i)).toBeInTheDocument();
      expect(
        screen.getByLabelText(/Schedule classification for Amoxicillin 500mg Capsule/i),
      ).toBeInTheDocument();
    });

    // Navigate to Organisation
    fireEvent.click(screen.getByRole('button', { name: /^Organisation$/i }));
    await waitFor(() => {
      expect(screen.getByText(/ST-COLLEGE/i)).toBeInTheDocument();
    });
  });

  it('renders one-page-per-shop recall print view with letterhead, batch, medicine, and recall date', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/login')) {
        return jsonResponse({
          token: 'test-jwt-token',
          user: {
            id: 'u_pharm',
            email: 'pharmacist@greenkettle.in',
            employeeCode: 'GK-003',
            fullName: 'Dr. Anita Deshpande',
            role: 'PHARMACIST',
            companyId: 'comp_gk',
            companyName: 'Greenkettle Pharmacy Group',
            sites: [],
          },
        });
      }
      if (url.includes('/organisation/company')) {
        return jsonResponse({
          company: {
            id: 'comp_gk',
            code: 'GKPHARM',
            name: 'Greenkettle Pharmacy Group',
            address: 'Satpur, Nashik',
            phone: '0253-2350000',
            email: null,
            gstin: '27AAACG1234F1Z5',
            drugLicenseNo: 'MH-NSK-2026-001',
            logoUrl: null,
            nearExpiryDaysDefault: 60,
            isActive: true,
          },
        });
      }
      if (url.includes('/organisation/sites')) {
        return jsonResponse({
          sites: [
            {
              id: 'site_1',
              companyId: 'comp_gk',
              code: 'ST-COLLEGE',
              name: 'College Road Pharmacy',
              type: 'STORE',
              address: 'College Road, Nashik',
              phone: null,
              gstin: null,
              drugLicenseNo: 'MH-NSK-2026-101',
              is24Hours: false,
              isActive: true,
            },
            {
              id: 'site_2',
              companyId: 'comp_gk',
              code: 'WH-SATPUR',
              name: 'Satpur Warehouse',
              type: 'WAREHOUSE',
              address: 'Satpur MIDC, Nashik',
              phone: null,
              gstin: null,
              drugLicenseNo: 'MH-NSK-2026-002',
              is24Hours: false,
              isActive: true,
            },
          ],
        });
      }
      if (url.includes('/organisation/users')) {
        return jsonResponse({ users: [] });
      }
      if (url.includes('/products')) {
        return jsonResponse({ items: [], total: 0 });
      }
      if (url.endsWith('/recalls')) {
        return jsonResponse([
          {
            id: 'rec_1',
            recallNo: 'REC-2026-01',
            productId: 'prod_1',
            batchNo: 'B-999',
            status: 'ACTIVE',
            reason: 'Contamination notice',
            notes: null,
            createdAt: '2026-12-20T08:00:00.000Z',
            liftedAt: null,
            liftReason: null,
            product: { id: 'prod_1', name: 'Amoxicillin 500mg Capsule', baseUnit: 'capsule' },
          },
        ]);
      }
      if (url.endsWith('/recalls/rec_1/pull-list')) {
        return jsonResponse({
          recall: {
            id: 'rec_1',
            recallNo: 'REC-2026-01',
            status: 'ACTIVE',
            batchNo: 'B-999',
            reason: 'Contamination notice',
            productId: 'prod_1',
            productName: 'Amoxicillin 500mg Capsule',
            baseUnit: 'capsule',
            createdAt: '2026-12-20T08:00:00.000Z',
            liftedAt: null,
            liftReason: null,
          },
          shops: [
            {
              siteId: 'site_1',
              siteCode: 'ST-COLLEGE',
              siteName: 'College Road Pharmacy',
              siteType: 'STORE',
              totalUnits: 20,
              items: [
                {
                  batchId: 'b1',
                  batchNo: 'B-999',
                  expiryDate: '2027-06-30T00:00:00.000Z',
                  productVariantId: 'var_1',
                  sku: 'AMOX-500-10S',
                  packLabel: 'Strip of 10',
                  unitsPerPack: 10,
                  quantityOnHand: 20,
                  packsOnHand: 2,
                },
              ],
            },
            {
              siteId: 'site_2',
              siteCode: 'WH-SATPUR',
              siteName: 'Satpur Warehouse',
              siteType: 'WAREHOUSE',
              totalUnits: 100,
              items: [
                {
                  batchId: 'b1',
                  batchNo: 'B-999',
                  expiryDate: '2027-06-30T00:00:00.000Z',
                  productVariantId: 'var_1',
                  sku: 'AMOX-500-10S',
                  packLabel: 'Strip of 10',
                  unitsPerPack: 10,
                  quantityOnHand: 100,
                  packsOnHand: 10,
                },
              ],
            },
          ],
          van: { totalUnits: 0, lines: [] },
        });
      }
      return jsonResponse({});
    });

    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Pharmacist \(Dr\. Anita\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Recalls$/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Recalls$/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Pull list for College Road Pharmacy/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Pull list for Satpur Warehouse/i)).toBeInTheDocument();
    });

    expect(screen.getAllByText('B-999')).toHaveLength(2);
    expect(screen.getAllByText('Amoxicillin 500mg Capsule')).toHaveLength(2);
    expect(screen.getAllByText('2026-12-20')).toHaveLength(2);
    expect(screen.getAllByText('RECALL PULL LIST')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: /Print Pull List/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });
});
