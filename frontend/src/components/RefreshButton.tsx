/**
 * Reloads just this page's data — no browser refresh, no lost filters.
 */
export function RefreshButton({
  onClick,
  busy = false,
  label = 'Refresh',
  className = '',
}: {
  onClick: () => void;
  busy?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      title={label}
      aria-label={label}
      className={`btn-ghost inline-flex items-center gap-1.5 ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`}
        aria-hidden="true"
      >
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
