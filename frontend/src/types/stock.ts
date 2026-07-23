import type { Paginated } from './product';

export type StockStatus =
  | 'ordered'
  | 'in_transit'
  | 'received'
  | 'in_warehouse'
  | 'sold_out'
  | 'expired'
  | 'cancelled';

export const STOCK_STATUSES: StockStatus[] = [
  'ordered',
  'in_transit',
  'received',
  'in_warehouse',
  'sold_out',
  'expired',
  'cancelled',
];

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  ordered: 'Ordered',
  in_transit: 'On the way to warehouse',
  received: 'Received',
  in_warehouse: 'In warehouse',
  sold_out: 'Sold out',
  expired: 'Expired',
  cancelled: 'Cancelled',
};

export interface Stock {
  id: string;
  product_id: string;
  vendor_id: string | null;
  vendor_name: string | null;
  batch_no: string | null;
  qty: string;
  qty_uom_id: string | null;
  buying_price_snapshot: string;
  buying_currency_id_snapshot: string | null;
  selling_price_snapshot: string;
  selling_currency_id_snapshot: string | null;
  manufacture_date: string | null;
  expiry_date: string | null;
  ordered_at: string | null;
  status: StockStatus;
  notes: string | null;
  created_at: string;
  created_by: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface StockInput {
  product_id: string;
  qty: number;
  qty_uom_id?: string;
  vendor_id?: string;
  vendor_name?: string;
  batch_no?: string;
  manufacture_date?: string;
  expiry_date?: string;
  ordered_at?: string;
  status?: StockStatus;
  notes?: string;
}

export type StockPage = Paginated<Stock>;

export interface ProductHistoryEntry {
  id: string;
  product_id: string;
  action: 'create' | 'update' | 'delete';
  changes: Record<string, { from: unknown; to: unknown }> | null;
  snapshot: Record<string, unknown> | null;
  changed_at: string;
  changed_by: string | null;
}
