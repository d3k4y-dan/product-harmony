import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Product Management — Full Stack (NestJS + React)" },
      {
        name: "description",
        content:
          "Downloadable full-stack Product Management app: NestJS + MySQL backend and React + Vite frontend.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="min-h-screen bg-[#faf8f2] text-[#0e0e0e]">
      <div className="mx-auto max-w-4xl px-6 py-16">
        <div className="flex items-center gap-3">
          <span className="h-10 w-10 rounded-lg bg-[#e6b325] flex items-center justify-center font-bold">
            P
          </span>
          <span className="font-serif text-2xl">Product Manager</span>
        </div>

        <h1 className="mt-10 font-serif text-4xl leading-tight">
          Full-stack Product Management scaffolded in this repo.
        </h1>
        <p className="mt-4 text-[#4a4a4a] max-w-2xl">
          Two independent, downloadable projects. They do not run inside the Lovable
          preview (Lovable's runtime cannot host NestJS or MySQL). Clone the repo and
          run each locally.
        </p>

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          <a
            className="block rounded-2xl border border-[#e9d7bd] bg-white p-6 shadow-sm hover:shadow-md transition"
            href="/backend/README.md"
          >
            <div className="text-xs uppercase tracking-wider text-[#8b5a2b] font-semibold">
              backend/
            </div>
            <div className="mt-1 font-serif text-xl">NestJS + TypeORM + MySQL</div>
            <p className="mt-2 text-sm text-[#4a4a4a]">
              REST API under <code>/api/v1</code>, Swagger at <code>/api/docs</code>,
              JWT auth, class-validator DTOs, standardized response envelope, soft
              deletes.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 text-sm text-[#3a8034] font-medium">
              cd backend && npm i && npm run start:dev →
            </div>
          </a>

          <a
            className="block rounded-2xl border border-[#e9d7bd] bg-white p-6 shadow-sm hover:shadow-md transition"
            href="/frontend/README.md"
          >
            <div className="text-xs uppercase tracking-wider text-[#8b5a2b] font-semibold">
              frontend/
            </div>
            <div className="mt-1 font-serif text-xl">Vite + React + React Router</div>
            <p className="mt-2 text-sm text-[#4a4a4a]">
              Dashboard, data table, barcode/product-code search, create + edit modals
              with decimal-precision validation, JWT-aware axios client. Themed in
              white · black · gold · brown · green.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 text-sm text-[#3a8034] font-medium">
              cd frontend && npm i && npm run dev →
            </div>
          </a>
        </div>

        <div className="mt-10 rounded-2xl border border-[#e9d7bd] bg-white p-6">
          <div className="font-serif text-lg">What's included</div>
          <ul className="mt-3 space-y-1 text-sm text-[#4a4a4a] list-disc list-inside">
            <li>
              <code>Product</code> entity with the exact schema (UUID PK, DECIMAL(10,3)
              / (10,2), audit fields, soft delete, indexed <code>product_barcode</code>,
              unique <code>productCode</code>).
            </li>
            <li>CRUD endpoints + <code>?search=</code> filter on productCode / barcode.</li>
            <li>Swagger docs, response envelope, global validation pipe.</li>
            <li>Local JWT auth — <code>created_by</code> / <code>updated_by</code> /
              <code>deleted_by</code> auto-populated from the signed-in user.</li>
            <li>Modular React app: components, layouts, hooks, services, types.</li>
          </ul>
        </div>

        <p className="mt-8 text-xs text-[#8b5a2b]">
          See <code>README-PROJECTS.md</code> at the repo root for the full guide.
        </p>
      </div>
    </div>
  );
}
