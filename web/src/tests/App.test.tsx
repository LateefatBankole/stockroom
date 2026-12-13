import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
});
