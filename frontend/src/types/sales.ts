export type SalesOrderStatus =
  | 'draft'
  | 'confirmed'
  | 'delivered'
  | 'invoiced'
  | 'paid'
  | 'cancelled';

export const SALES_ORDER_STATUSES: SalesOrderStatus[] = [
  'draft',
  'confirmed',
  'delivered',
  'invoiced',
  'paid',
  'cancelled',
];

export const SALES_STATUS_LABEL: Record<SalesOrderStatus, string> = {
  draft: 'Draft',
  confirmed: 'Confirmed',
  delivered: 'Delivered',
  invoiced: 'Invoiced',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

export const SALES_STATUS_TONE: Record<SalesOrderStatus, string> = {
  draft: 'bg-paper-warm text-brown-600 border-brown-200',
  confirmed: 'bg-gold-50 text-ink border-gold-200',
  delivered: 'bg-gold-50 text-ink border-gold-200',
  invoiced: 'bg-forest-50 text-forest-500 border-forest-100',
  paid: 'bg-forest-50 text-forest-500 border-forest-100',
  cancelled: 'bg-brown-50 text-brown-600 border-brown-200',
};

/** Mirrors the backend forward-only machine. */
export const SALES_ALLOWED_FROM: Record<SalesOrderStatus, SalesOrderStatus[]> = {
  draft: [],
  confirmed: ['draft'],
  delivered: ['confirmed'],
  invoiced: ['delivered', 'confirmed'],
  paid: ['invoiced'],
  cancelled: ['draft', 'confirmed'],
};

export function nextSalesStatuses(current: SalesOrderStatus): SalesOrderStatus[] {
  return SALES_ORDER_STATUSES.filter((s) => SALES_ALLOWED_FROM[s].includes(current));
}

export interface SalesOrderItem {
  id: string;
  product_id: string;
  stock_id: string | null;
  product_code: string | null;
  description: string | null;
  qty: string;
  uom_id: string | null;
  uom_code: string | null;
  unit_price: string;
  unit_cost_snapshot: string;
  discount_amount: string;
  line_total: string;
}

export interface SalesOrder {
  id: string;
  order_no: string;
  customer_id: string;
  customer_code: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  order_date: string;
  expected_delivery_date: string | null;
  status: SalesOrderStatus;
  currency_code: string | null;
  currency_symbol: string | null;
  subtotal: string;
  discount_amount: string;
  vat_rate: string;
  vat_amount: string;
  total_amount: string;
  amount_paid: string;
  outstanding_amount: string;
  invoice_no: string | null;
  invoiced_at: string | null;
  paid_at: string | null;
  cancel_reason: string | null;
  notes: string | null;
  items: SalesOrderItem[];
  created_at: string;
  created_by: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface SalesOrderItemInput {
  product_id: string;
  qty: number;
  unit_price?: number;
  discount_amount?: number;
  uom_id?: string;
  stock_id?: string;
}

export interface SalesOrderInput {
  customer_id: string;
  order_date?: string;
  expected_delivery_date?: string;
  currency_code?: string;
  vat_rate?: number;
  notes?: string;
  items: SalesOrderItemInput[];
}

export type SalesDocType = 'delivery_order' | 'sales_invoice';

export const SALES_DOC_LABEL: Record<SalesDocType, string> = {
  delivery_order: 'Delivery order',
  sales_invoice: 'Sales invoice',
};

export interface SalesDocument {
  id: string;
  doc_no: string;
  doc_type: SalesDocType;
  order_id: string;
  issued_at: string;
  issued_by: string | null;
}
