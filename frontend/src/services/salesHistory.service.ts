import { api } from './api';
import type { Paginated } from '../types/product';

export interface SalesHistoryEntry {
  id: string;
  order_id: string;
  action: 'create' | 'update' | 'delete' | 'status_change' | 'document' | 'payment';
  changes: Record<string, unknown> | null;
  snapshot: Record<string, unknown> | null;
  changed_at: string;
  changed_by: string | null;
}

export const salesHistoryService = {
  async list(orderId: string, params: { page?: number; limit?: number } = {}) {
    const { data } = await api.get<Paginated<SalesHistoryEntry>>(`/sales/${orderId}/history`, {
      params,
    });
    return data;
  },
};
