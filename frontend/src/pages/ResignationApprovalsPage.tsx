import { useState } from 'react';
import { useAutoRefresh, isBackgroundRefresh } from '../hooks/useAutoRefresh';
import { RefreshButton } from '../components/RefreshButton';
import { resignationService } from '../services/resignation.service';
import { usePermissions } from '../hooks/usePermissions';
import { toast } from '../lib/toast';
import { notifyApiError, type ApiError } from '../services/api';
import { UserName } from '../components/UserName';
import { Pagination } from '../components/Pagination';
import {
  RESIGNATION_REASON_LABEL,
  RESIGNATION_STATUSES,
  RESIGNATION_STATUS_LABEL,
  RESIGNATION_STATUS_TONE,
  type ResignationRow,
} from '../types/resignation';

const money = (v: string | number) =>
  `SR ${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** People → Resignation approvals. Supervisor → manager → admin sign off. */
export function ResignationApprovalsPage() {
  const { isAdmin, canApproveLeave: canReview, isManager } = usePermissions();

  const [all, setAll] = useState<ResignationRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(!isBackgroundRefresh());
    setLoadError(null);
    try {
      const res = await resignationService.list({
        status: statusFilter || undefined,
        page,
      });
      setAll(res.items);
      setTotal(res.total);
      setLimit(res.limit);
    } catch (e) {
      setLoadError((e as ApiError).userMessage ?? 'Could not load resignations');
    } finally {
      setLoading(false);
    }
  };

  const { refresh, refreshing } = useAutoRefresh(load, [statusFilter, page]);

  const decide = async (row: ResignationRow, action: 'approve' | 'reject') => {
    setBusyId(row.id);
    try {
      await resignationService.decide(row.id, action);
      toast('success', `Resignation ${action === 'approve' ? 'approved' : 'rejected'}`);
      await load();
    } catch (e) {
      notifyApiError(e, 'Could not record that decision');
    } finally {
      setBusyId(null);
    }
  };

  /** Chain: supervisor clears step 1, manager step 2, admin the final step. */
  const canDecide = (row: ResignationRow) => {
    if (row.status === 'pending_admin') return isAdmin;
    if (row.status === 'pending_manager') return isAdmin || isManager;
    if (row.status === 'pending_supervisor') return canReview;
    return false;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl text-ink">Resignation approvals</h1>
          <p className="text-sm text-brown-500">
            Sign-off runs supervisor → manager → admin. The end-of-service benefit is 50% of the
            basic salary for every completed year since joining.
          </p>
        </div>
        <RefreshButton onClick={refresh} busy={refreshing} />
      </div>

      {loadError && <div className="card border-red-200 p-4 text-sm text-red-600">{loadError}</div>}

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="label" htmlFor="res-status">Status</label>
          <select
            id="res-status"
            className="input"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All</option>
            {RESIGNATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {RESIGNATION_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn-ghost" onClick={() => void load()}>
          Refresh
        </button>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-brown-100 text-left text-xs uppercase tracking-wide text-brown-500">
              {['Employee', 'Dates', 'Reason', 'Service', 'Benefit', 'Status', 'Decided by', ''].map(
                (h) => (
                  <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-brown-500">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && !all.length && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-brown-500">
                  No resignations
                </td>
              </tr>
            )}
            {all.map((r) => (
              <tr key={r.id} className="border-b border-brown-50 align-top hover:bg-paper-soft">
                <td className="px-3 py-2">
                  <div className="font-medium text-ink">{r.employee_name ?? '—'}</div>
                  <div className="text-xs text-brown-500">
                    {r.employee_code ?? ''} {r.job_title ? `· ${r.job_title}` : ''}
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-ink-muted">
                  {r.resignation_date} → {r.last_working_date}
                  <div className="text-xs text-brown-500">{r.notice_period_days} days notice</div>
                </td>
                <td className="px-3 py-2 text-ink-muted">
                  {RESIGNATION_REASON_LABEL[r.reason_type]}
                  <div className="text-xs text-brown-500">{r.reason}</div>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-ink-muted">
                  {r.service_years} yrs
                  <div className="text-xs text-brown-500">{r.service_months} months</div>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-ink">
                  {money(r.benefit_amount)}
                  <div className="text-xs text-brown-500">
                    basic {money(r.benefit_basic_salary)}
                  </div>
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${RESIGNATION_STATUS_TONE[r.status]}`}
                  >
                    {RESIGNATION_STATUS_LABEL[r.status]}
                  </span>
                  {r.rejection_reason && (
                    <div className="text-xs text-brown-500">{r.rejection_reason}</div>
                  )}
                </td>
                <td className="px-3 py-2 text-xs text-brown-500">
                  {r.decided_by ? (
                    <>
                      <div className="text-ink-muted">
                        <UserName value={r.decided_by} />
                      </div>
                      <div className="uppercase tracking-wide">{r.decided_by_role}</div>
                      <div>{r.decided_at?.slice(0, 10)}</div>
                    </>
                  ) : (
                    '—'
                  )}
                  {r.supervisor_by && (
                    <div>
                      Supervisor: <UserName value={r.supervisor_by} />
                    </div>
                  )}
                  {r.manager_by && (
                    <div>
                      Manager: <UserName value={r.manager_by} />
                    </div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap justify-end gap-1">
                    {canDecide(r) && (
                      <>
                        <button
                          className="btn-ghost !px-2 !py-1 text-xs"
                          disabled={busyId === r.id}
                          onClick={() => void decide(r, 'approve')}
                        >
                          Approve
                        </button>
                        <button
                          className="btn-ghost !px-2 !py-1 text-xs text-brown-600"
                          disabled={busyId === r.id}
                          onClick={() => void decide(r, 'reject')}
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Pagination
        page={page}
        limit={limit}
        total={total}
        onPage={setPage}
        noun="resignation"
      />
    </div>
  );
}
