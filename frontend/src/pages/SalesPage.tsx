import { useEffect, useState } from 'react';
import { salesService } from '../services/sales.service';
import { SalesOrderModal } from '../components/SalesOrderModal';
import { usePermissions } from '../hooks/usePermissions';
import { formatMoney } from '../types/stock';
import { toast } from '../lib/toast';
import {
  SALES_DOC_LABEL,
  SALES_ORDER_STATUSES,
  SALES_STATUS_LABEL,
  SALES_STATUS_TONE,
  nextSalesStatuses,
  type SalesDocument,
  type SalesOrder,
  type SalesOrderStatus,
} from '../types/sales';

export function SalesPage() {
  const { canWriteSales, canDeleteSales } = usePermissions();
  const [rows, setRows] = useState<SalesOrder[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<SalesOrder | null>(null);
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [docs, setDocs] = useState<Record<string, SalesDocument[]>>({});

  /** Delivery orders and invoices are issued by the system — fetch on expand. */
  const loadDocuments = async (id: string) => {
    try {
      const list = await salesService.documents(id);
      setDocs((d) => ({ ...d, [id]: list }));
    } catch {
      setDocs((d) => ({ ...d, [id]: [] }));
    }
  };

  const toggleExpand = (id: string) => {
    const next = expanded === id ? null : id;
    setExpanded(next);
    if (next && !docs[next]) void loadDocuments(next);
  };

  const openDocument = async (orderId: string, docId: string) => {
    try {
      await salesService.openDocument(orderId, docId);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not open the document');
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await salesService.list({ search: search.trim() || undefined, status: status || undefined }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load sales orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const advance = async (o: SalesOrder, next: SalesOrderStatus) => {
    const body: { status: SalesOrderStatus; invoice_no?: string; amount_paid?: number; reason?: string } = {
      status: next,
    };
    if (next === 'cancelled') {
      const reason = window.prompt(`Cancel ${o.order_no}? Reason:`);
      if (!reason) return;
      body.reason = reason;
    }
    if (next === 'paid') {
      const amount = window.prompt(`Amount received for ${o.order_no}`, o.outstanding_amount);
      if (amount === null) return;
      body.amount_paid = Number(amount);
    }
    await salesService.changeStatus(o.id, body);
    toast(
      'success',
      next === 'delivered'
        ? `${o.order_no} delivered — delivery order generated`
        : next === 'invoiced'
          ? `${o.order_no} invoiced — invoice generated`
          : `${o.order_no} → ${SALES_STATUS_LABEL[next]}`,
    );
    if (expanded === o.id || docs[o.id]) void loadDocuments(o.id);
    void load();
  };

  const partialPayment = async (o: SalesOrder) => {
    const amount = window.prompt(`Record a payment for ${o.order_no} (outstanding ${o.outstanding_amount})`);
    if (!amount) return;
    await salesService.recordPayment(o.id, Number(amount));
    toast('success', 'Payment recorded');
    void load();
  };

  const remove = async (o: SalesOrder) => {
    if (!window.confirm(`Delete sales order ${o.order_no}?`)) return;
    await salesService.remove(o.id);
    void load();
  };

  const totalValue = rows.reduce((s, o) => s + Number(o.total_amount), 0);
  const outstanding = rows.reduce((s, o) => s + Number(o.outstanding_amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl text-ink">Sales</h1>
          <p className="text-sm text-brown-500">
            {rows.length} order{rows.length === 1 ? '' : 's'} · {formatMoney(totalValue, rows[0]?.currency_code ?? 'SAR')} billed ·{' '}
            {formatMoney(outstanding, rows[0]?.currency_code ?? 'SAR')} outstanding
          </p>
        </div>
        {canWriteSales && (
          <button className="btn-gold" onClick={() => setCreating(true)}>
            + New sales order
          </button>
        )}
      </div>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[220px] flex-1">
          <label className="label">Search</label>
          <input
            className="input"
            placeholder="Order no, invoice no, customer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
          />
        </div>
        <div>
          <label className="label">Status</label>
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            {SALES_ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {SALES_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-ghost" onClick={() => void load()}>
          Apply
        </button>
      </div>

      {error && <div className="card border-red-200 p-4 text-sm text-red-600">{error}</div>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-brown-100 text-left text-xs uppercase tracking-wide text-brown-500">
              {['Order', 'Customer', 'Date', 'Status', 'Total', 'Outstanding', ''].map((h) => (
                <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-brown-500">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && !rows.length && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-brown-500">
                  No sales orders yet
                </td>
              </tr>
            )}
            {rows.map((o) => (
              <>
                <tr key={o.id} className="border-b border-brown-50 hover:bg-paper-soft">
                  <td className="px-3 py-2">
                    <button
                      className="font-medium text-ink underline-offset-2 hover:underline"
                      onClick={() => toggleExpand(o.id)}
                    >
                      {o.order_no}
                    </button>
                    {o.invoice_no && <div className="text-xs text-brown-500">{o.invoice_no}</div>}
                  </td>
                  <td className="px-3 py-2 text-ink-muted">
                    {o.customer_name ?? '—'}
                    {o.customer_code && <span className="block text-xs text-brown-500">{o.customer_code}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-ink-muted">{o.order_date}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${SALES_STATUS_TONE[o.status]}`}
                    >
                      {SALES_STATUS_LABEL[o.status]}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-ink">{formatMoney(o.total_amount, o.currency_code)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-ink-muted">
                    {formatMoney(o.outstanding_amount, o.currency_code)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap justify-end gap-1">
                      {canWriteSales &&
                        nextSalesStatuses(o.status).map((n) => (
                          <button
                            key={n}
                            className="btn-ghost !px-2 !py-1 text-xs"
                            onClick={() => void advance(o, n)}
                          >
                            {SALES_STATUS_LABEL[n]}
                          </button>
                        ))}
                      {canWriteSales && o.status === 'invoiced' && (
                        <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => void partialPayment(o)}>
                          Payment
                        </button>
                      )}
                      {canWriteSales && o.status === 'draft' && (
                        <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setEditing(o)}>
                          Edit
                        </button>
                      )}
                      {canDeleteSales && (
                        <button
                          className="btn-ghost !px-2 !py-1 text-xs text-brown-600"
                          onClick={() => void remove(o)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                {expanded === o.id && (
                  <tr key={`${o.id}-items`} className="bg-paper-soft">
                    <td colSpan={7} className="px-3 py-3">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-brown-500">
                            <th className="py-1">Product</th>
                            <th className="py-1">Qty</th>
                            <th className="py-1">Unit price</th>
                            <th className="py-1">Discount</th>
                            <th className="py-1">Line total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {o.items.map((i) => (
                            <tr key={i.id} className="text-ink-muted">
                              <td className="py-1">
                                <span className="font-medium text-ink">{i.product_code ?? '—'}</span>
                                {i.description && <span className="block">{i.description}</span>}
                              </td>
                              <td className="py-1">
                                {i.qty}
                                {i.uom_code ? ` ${i.uom_code}` : ''}
                              </td>
                              <td className="py-1">{formatMoney(i.unit_price, o.currency_code)}</td>
                              <td className="py-1">{formatMoney(i.discount_amount, o.currency_code)}</td>
                              <td className="py-1 text-ink">{formatMoney(i.line_total, o.currency_code)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <div className="mt-2 text-xs text-brown-500">
                        Subtotal {formatMoney(o.subtotal, o.currency_code)} · VAT {o.vat_rate}% (
                        {formatMoney(o.vat_amount, o.currency_code)}) · Paid {formatMoney(o.amount_paid, o.currency_code)}
                        {o.cancel_reason ? ` · Cancelled: ${o.cancel_reason}` : ''}
                      </div>

                      <div className="mt-3 border-t border-brown-100 pt-2">
                        <div className="text-xs font-medium uppercase tracking-wide text-brown-500">
                          System documents
                        </div>
                        {!docs[o.id]?.length ? (
                          <p className="mt-1 text-xs text-brown-500">
                            A delivery order is issued on delivery and an invoice on invoicing.
                          </p>
                        ) : (
                          <div className="mt-1 flex flex-wrap gap-2">
                            {docs[o.id].map((d) => (
                              <button
                                key={d.id}
                                className="btn-ghost !px-2 !py-1 text-xs"
                                onClick={() => void openDocument(o.id, d.id)}
                              >
                                {SALES_DOC_LABEL[d.doc_type]} · {d.doc_no}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </>
            ))}
          </tbody>
        </table>
      </div>

      {(creating || editing) && (
        <SalesOrderModal
          order={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
