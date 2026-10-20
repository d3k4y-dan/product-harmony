interface Props {
  page: number;
  limit: number;
  total: number;
  onPage: (page: number) => void;
  /** Word used in the summary line, e.g. "order" -> "12 orders". */
  noun?: string;
  /** Irregular plural, e.g. "entry" -> "entries". */
  plural?: string;
}

/**
 * Shared page control for every table in the app.
 *
 * Stays out of the way when there is only a single page of rows.
 */
export function Pagination({ page, limit, total, onPage, noun = 'record', plural }: Props) {
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, limit)));
  if (total === 0) return null;
  const first = (page - 1) * limit + 1;
  const last = Math.min(total, page * limit);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
      <div className="text-xs text-brown-500">
        Showing {first}–{last} of {total} {total === 1 ? noun : plural ?? `${noun}s`} · Page {page}{' '}
        of {totalPages}
      </div>
      <div className="flex gap-2">
        <button
          className="btn-ghost !py-1 !px-3 text-xs"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </button>
        <button
          className="btn-ghost !py-1 !px-3 text-xs"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
