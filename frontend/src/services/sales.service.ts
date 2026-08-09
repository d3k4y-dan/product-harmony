import { api } from './api';
import type { SalesOrder, SalesOrderInput, SalesOrderStatus } from '../types/sales';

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
  async remove(id: string) {
    const { data } = await api.delete<{ id: string; deleted: boolean }>(`/sales/${id}`);
    return data;
  },
};
