import { http } from '@/api/http';

export interface TestInvoice {
  invoice_no: string;
  period: string;
  amount: number | string;
  status: string;
  due_date: string | null;
  overdue: boolean;
  days_overdue: number | null;
  account: { id: number; username: string; full_name: string | null };
}

export interface CreateTestInvoice {
  account_id: number;
  period?: string;
  parcels?: number;
}

export interface TestLocation {
  id: number;
  name: string;
  code: string;
  in_storage: number;
  capacity: number;
  overdue: number;
}

export interface CreateTestParcels {
  location_id: number;
  count: number;
  parcel_type: string;
  days_ago: number;
  collected_after_days?: number;
  charges: boolean;
}

const enc = encodeURIComponent;

export const testApi = {
  invoices: () => http.get<TestInvoice[]>('/api/super/test/invoices'),
  createInvoice: (body: CreateTestInvoice) => http.post('/api/super/test/invoices', { ...body }),
  pay: (no: string) => http.post(`/api/super/invoices/${enc(no)}/pay`),
  unpay: (no: string) => http.post(`/api/super/test/invoices/${enc(no)}/unpay`),
  deleteInvoice: (no: string) => http.delete(`/api/super/test/invoices/${enc(no)}`),

  async locations(): Promise<TestLocation[]> {
    const r: any = await http.get('/api/super/overview/locations', { limit: 'all' }); // eslint-disable-line @typescript-eslint/no-explicit-any
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (Array.isArray(r) ? r : r.data ?? []).map((l: any) => ({
      id: Number(l.id),
      name: l.name,
      code: l.code ?? l.client_code ?? '',
      in_storage: Number(l.in_storage ?? 0),
      capacity: Number(l.capacity ?? 0),
      overdue: Number(l.overdue ?? 0),
    }));
  },
  createParcels: (body: CreateTestParcels) => http.post<{ count: number; charges: number | boolean }>('/api/super/test/parcels', { ...body }),
  deleteParcels: (locationId: number) => http.delete<Record<string, unknown>>('/api/super/test/parcels', { location_id: locationId }),
};
