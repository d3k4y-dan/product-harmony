import { api, getToken } from './api';
import type {
  SalesDocument,
  SalesOrder,
  SalesOrderInput,
  SalesOrderStatus,
} from '../types/sales';

export const salesService = {
  async list(params: { search?: string; status?: string; customer_id?: string } = {}) {
    const { data } = await api.get<SalesOrder[]>('/sales', { params });
    return data;
  },
  async get(id: string) {
    const { data } = await api.get<SalesOrder>(`/sales/${id}`);
    return data;
  },
  async create(input: SalesOrderInput) {
    const { data } = await api.post<SalesOrder>('/sales', input);
    return data;
  },
  async update(id: string, input: Partial<SalesOrderInput>) {
    const { data } = await api.patch<SalesOrder>(`/sales/${id}`, input);
    return data;
  },
  async changeStatus(
    id: string,
    body: { status: SalesOrderStatus; invoice_no?: string; amount_paid?: number; reason?: string },
  ) {
    const { data } = await api.post<SalesOrder>(`/sales/${id}/status`, body);
    return data;
  },
  async recordPayment(id: string, amount: number) {
    const { data } = await api.post<SalesOrder>(`/sales/${id}/payments`, { amount });
    return data;
  },
  /** System-issued delivery orders / invoices for an order. */
  async documents(id: string) {
    const { data } = await api.get<SalesDocument[]>(`/sales/${id}/documents`);
    return data;
  },
  /** Streams the printable HTML through an authenticated fetch, then opens it. */
  async openDocument(id: string, docId: string) {
    const res = await fetch(`${api.defaults.baseURL}/sales/${id}/documents/${docId}/print`, {
      headers: { Authorization: `Bearer ${getToken() ?? ''}` },
    });
    if (!res.ok) throw new Error('Could not open that document');
    const html = await res.text();
    const win = window.open('', '_blank', 'noopener');
    if (!win) throw new Error('Allow pop-ups to view the document');
    win.document.write(html);
    win.document.close();
  },

  async remove(id: string) {
    const { data } = await api.delete<{ id: string; deleted: boolean }>(`/sales/${id}`);
    return data;
  },
};
