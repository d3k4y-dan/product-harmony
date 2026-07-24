# Stock Lifecycle & Status Automation

Refactor stock so its status is never edited by hand — it advances only when the stage's document (PO, Dispatch, GRN, Putaway, Sales Invoice, Write-Off, Cancellation) is generated.

## 1. Backend (NestJS)

### New entity: `stock_documents`
One table for all lifecycle documents (keeps the schema small; extensible per type via a JSON payload).

Columns:
- `id` (uuid)
- `stock_id` (fk → product_stock)
- `doc_type` enum: `po | dispatch | grn | putaway | sales_invoice | write_off | cancellation`
- `doc_number` (auto: `PO-YYYYMMDD-NNNN`, `GRN-…`, etc. via per-type counter, reusing the `BarcodeCounter` pattern)
- `payload` JSON (type-specific fields: carrier, tracking_no, received_qty, invoice_no, customer, reason…)
- `generated_at`, `generated_by`
- audit + soft-delete columns

Grants + policies: authenticated CRUD (NestJS + JWT — no RLS here, MySQL).

### Status transition rules (server-enforced)
Map doc_type → next status:
- `po` → `ordered`
- `dispatch` → `in_transit`
- `grn` → `received`
- `putaway` → `in_warehouse`
- `sales_invoice` → `sold_out`
- `write_off` → `expired`
- `cancellation` → `cancelled`

Allowed transitions matrix guards out-of-order calls (e.g. can't GRN before dispatch). Violations → `400`.

### Endpoints
- `POST /stock` — creates stock (status `ordered`) AND auto-creates the `po` document in the same transaction. Response now includes `{ stock, po_document }`.
- `GET /stock/:id/documents` — list documents.
- `POST /stock/:id/documents` — body `{ doc_type, payload }`. Validates transition, inserts document, updates stock status, writes history.
- `GET /stock/documents/:id/pdf` — renders a simple printable HTML→PDF (using `pdfkit`, Worker-safe) OR returns styled HTML for browser print (chosen: HTML, keeps deps light and lets frontend also print). Returns `text/html` with a print-optimized template per doc_type.
- Remove `status` from `UpdateStockDto` (ignored if sent).

### Files touched / added
- add: `backend/src/stock/stock-document.entity.ts`
- add: `backend/src/stock/dto/create-stock-document.dto.ts`
- add: `backend/src/stock/stock-documents.service.ts`
- add: `backend/src/stock/stock-documents.controller.ts` (mounted under `/stock`)
- add: `backend/src/stock/document-templates.ts` (HTML templates per doc_type)
- edit: `stock.service.ts` — create() also generates PO; drop manual status writes in update()
- edit: `stock.module.ts` — register new entity + providers
- edit: `dto/update-stock.dto.ts` — remove `status`

## 2. Frontend (React/Vite)

### Types & service
- Add `StockDocument`, `StockDocType` in `types/stock.ts`.
- Add `stockDocuments.service.ts` with `list`, `create`, `openPdf(id)`.

### StockPage refactor
Replace the single "edit" affordance with a **lifecycle panel** per row (drawer/modal):

Actions displayed as a horizontal stepper — each step is a button, enabled only when the previous stage is complete:

```text
[✓ PO]  →  [Dispatch]  →  [GRN]  →  [Putaway]  →  [Sales Invoice]
                                                         │
                        [Write-Off]     [Cancel]  ───────┘
```

Clicking an enabled stage opens a small stage-specific form (carrier + tracking for Dispatch, received_qty + received_at for GRN, invoice_no + customer for Sales Invoice, reason for Write-Off / Cancel). Submit posts the document, backend flips the status, UI refreshes and auto-opens the generated document in a new tab for printing.

### Status field
- In `StockPage` table and any form: render status as a **read-only badge**, never a dropdown.
- Remove the `status` field from the create/edit stock form.

### PO auto-download on create
After `stockService.create(...)` resolves, immediately open `/stock/documents/{po_id}/pdf` in a new tab so the user gets the PO without an extra click.

### Files touched / added
- add: `frontend/src/services/stockDocuments.service.ts`
- add: `frontend/src/components/StockLifecyclePanel.tsx`
- add: `frontend/src/components/StockDocumentForm.tsx` (per-stage form)
- edit: `frontend/src/pages/StockPage.tsx` — read-only status, wire lifecycle panel, auto-open PO on create
- edit: `frontend/src/types/stock.ts` — new document types, drop `status` from `StockInput`

## 3. Out of scope
- Real PDF generation (HTML print view is used; can be upgraded later).
- Vendor/customer master data (still free-text placeholder).
- Partial receipts / split shipments (single-doc-per-stage for now).
