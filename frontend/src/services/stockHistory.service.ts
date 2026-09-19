import { api } from './api';
import type { Paginated } from '../types/product';

export interface StockHistoryEntry {
  id: string;
  stock_id: string;
  action: 'create' | 'update' | 'delete' | 'status_change' | 'document' | 'attachment';
  changes: Record<string, unknown> | null;
  snapshot: Record<string, unknown> | null;
  changed_at: string;
  changed_by: string | null;
}

export const stockHistoryService = {
  async list(stockId: string, params: { page?: number; limit?: number } = {}) {
    const { data } = await api.get<Paginated<StockHistoryEntry>>(`/stock/${stockId}/history`, {
      params,
    });
    return data;
  },
};
