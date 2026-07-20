import { useEffect, useState, type FormEvent } from 'react';
import type { Product, ProductInput } from '../types/product';

interface Props {
  product: Product | null;
  onClose: () => void;
  onSubmit: (input: ProductInput) => Promise<void>;
}

interface FormState {
  description: string;
  baseQty: string;
  weight: string;
  buyingPrice: string;
  sellingPrice: string;
  productCode: string;
  product_barcode: string;
}

const empty: FormState = {
  description: '',
  baseQty: '0.000',
  weight: '0.000',
  buyingPrice: '0.00',
  sellingPrice: '0.00',
  productCode: '',
  product_barcode: '',
};

const dec = (places: number) => new RegExp(`^\\d+(\\.\\d{1,${places}})?$`);

export function ProductModal({ product, onClose, onSubmit }: Props) {
  const [form, setForm] = useState<FormState>(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setForm({
        description: product.description,
        baseQty: Number(product.baseQty).toFixed(3),
        weight: Number(product.weight).toFixed(3),
        buyingPrice: Number(product.buyingPrice).toFixed(2),
        sellingPrice: Number(product.sellingPrice).toFixed(2),
        productCode: product.productCode,
        product_barcode: product.product_barcode ?? '',
      });
    } else {
      setForm(empty);
    }
    setErrors({});
    setApiError(null);
  }, [product]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const validate = (): boolean => {
    const e: Partial<Record<keyof FormState, string>> = {};
    if (!form.description.trim()) e.description = 'Required';
    if (!form.productCode.trim()) e.productCode = 'Required';
    else if (form.productCode.length > 255) e.productCode = 'Max 255 chars';
    if (form.product_barcode && form.product_barcode.length > 255)
      e.product_barcode = 'Max 255 chars';
    if (!dec(3).test(form.baseQty)) e.baseQty = 'Up to 3 decimals';
    if (!dec(3).test(form.weight)) e.weight = 'Up to 3 decimals';
    if (!dec(2).test(form.buyingPrice)) e.buyingPrice = 'Up to 2 decimals';
    if (!dec(2).test(form.sellingPrice)) e.sellingPrice = 'Up to 2 decimals';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setApiError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      await onSubmit({
        description: form.description.trim(),
        productCode: form.productCode.trim(),
        product_barcode: form.product_barcode.trim() || undefined,
        baseQty: Number(form.baseQty),
        weight: Number(form.weight),
        buyingPrice: Number(form.buyingPrice),
        sellingPrice: Number(form.sellingPrice),
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ??
        (err instanceof Error ? err.message : 'Failed to save');
      setApiError(Array.isArray(msg) ? msg.join(', ') : String(msg));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="card w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl text-ink">{product ? 'Edit product' : 'New product'}</h3>
          <button
            type="button"
            className="text-brown-500 hover:text-ink text-xl leading-none"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {apiError && (
          <div className="mb-4 rounded-lg border border-brown-200 bg-brown-50 px-3 py-2 text-sm text-brown-600">
            {apiError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Product code *" error={errors.productCode} full>
            <input
              className="input"
              value={form.productCode}
              onChange={(e) => set('productCode', e.target.value)}
              maxLength={255}
            />
          </Field>
          <Field label="Barcode" error={errors.product_barcode} full>
            <input
              className="input font-mono"
              value={form.product_barcode}
              onChange={(e) => set('product_barcode', e.target.value)}
              maxLength={255}
            />
          </Field>

          <Field label="Description *" error={errors.description} full>
            <textarea
              className="input min-h-[80px]"
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
            />
          </Field>

          <Field label="Base qty (3dp)" error={errors.baseQty}>
            <input
              className="input"
              type="number"
              step="0.001"
              min="0"
              value={form.baseQty}
              onChange={(e) => set('baseQty', e.target.value)}
            />
          </Field>
          <Field label="Weight (3dp)" error={errors.weight}>
            <input
              className="input"
              type="number"
              step="0.001"
              min="0"
              value={form.weight}
              onChange={(e) => set('weight', e.target.value)}
            />
          </Field>

          <Field label="Buying price (2dp)" error={errors.buyingPrice}>
            <input
              className="input"
              type="number"
              step="0.01"
              min="0"
              value={form.buyingPrice}
              onChange={(e) => set('buyingPrice', e.target.value)}
            />
          </Field>
          <Field label="Selling price (2dp)" error={errors.sellingPrice}>
            <input
              className="input"
              type="number"
              step="0.01"
              min="0"
              value={form.sellingPrice}
              onChange={(e) => set('sellingPrice', e.target.value)}
            />
          </Field>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-gold" disabled={submitting}>
            {submitting ? 'Saving…' : product ? 'Save changes' : 'Create'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  error,
  children,
  full,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <div className={full ? 'sm:col-span-2' : ''}>
      <label className="label">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-brown-500">{error}</p>}
    </div>
  );
}
