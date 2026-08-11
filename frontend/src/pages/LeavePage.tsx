import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { leaveService } from '../services/leave.service';
import { usePermissions } from '../hooks/usePermissions';
import { toast } from '../lib/toast';
import { notifyApiError, type ApiError } from '../services/api';
import {
  LEAVE_STATUSES,
  LEAVE_STATUS_LABEL,
  LEAVE_STATUS_TONE,
  LEAVE_TYPES,
  LEAVE_TYPE_LABEL,
  type LeaveBalance,
  type LeaveRequestRow,
  type LeaveType,
} from '../types/leave';

const today = () => new Date().toISOString().slice(0, 10);

export function LeavePage() {
  const { canApproveLeave, canFinalApproveLeave } = usePermissions();

  const [rows, setRows] = useState<LeaveRequestRow[]>([]);
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [scope, setScope] = useState<'mine' | 'team'>(canApproveLeave ? 'team' : 'mine');

  const [leaveType, setLeaveType] = useState<LeaveType>('casual');
  const [fromDate, setFromDate] = useState(today());
  const [toDate, setToDate] = useState(today());
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [list, bal] = await Promise.all([
        leaveService.list({
          status: statusFilter || undefined,
          mine: scope === 'mine' || !canApproveLeave,
        }),
        leaveService.balances().catch(() => [] as LeaveBalance[]),
      ]);
      setRows(list);
      setBalances(bal);
    } catch (e) {
      setLoadError((e as ApiError).userMessage ?? 'Could not load leave requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, scope]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      toast('error', 'Give a short reason for the leave');
      return;
    }
    if (toDate < fromDate) {
      toast('error', 'The end date cannot be before the start date');
      return;
    }
    setSaving(true);
    try {
      await leaveService.apply({
        leave_type: leaveType,
        from_date: fromDate,
        to_date: toDate,
        reason: reason.trim(),
      });
      toast('success', 'Leave request submitted for approval');
      setReason('');
      await load();
    } catch (e) {
      notifyApiError(e, 'Could not submit the leave request');
    } finally {
      setSaving(false);
    }
  };

  const decide = async (row: LeaveRequestRow, action: 'approve' | 'reject') => {
    const note = window.prompt(
      `${action === 'approve' ? 'Approve' : 'Reject'} ${row.employee_name ?? 'this request'} — note (optional)`,
      '',
    );
    if (note === null) return;
    try {
      await leaveService.decide(row.id, action, note || undefined);
      toast('success', `Request ${action === 'approve' ? 'approved' : 'rejected'}`);
      await load();
    } catch (e) {
      notifyApiError(e, 'Could not record that decision');
    }
  };

  const cancel = async (row: LeaveRequestRow) => {
    if (!window.confirm('Withdraw this leave request?')) return;
    try {
      await leaveService.cancel(row.id);
      toast('success', 'Request withdrawn');
      await load();
    } catch (e) {
      notifyApiError(e, 'Could not withdraw the request');
    }
  };

  /** A request is actionable when the viewer owns the stage it is waiting on. */
  const canDecide = (row: LeaveRequestRow) =>
    (row.status === 'pending_supervisor' && canApproveLeave) ||
    (row.status === 'pending_manager' && canFinalApproveLeave);

  const pending = useMemo(
    () => rows.filter((r) => r.status.startsWith('pending')).length,
    [rows],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl text-ink">Leave</h1>
        <p className="text-sm text-brown-500">
          {rows.length} request{rows.length === 1 ? '' : 's'} · {pending} awaiting a decision
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {balances.map((b) => (
          <div key={b.leave_type} className="card p-4">
            <div className="text-xs uppercase tracking-wide text-brown-500">
              {LEAVE_TYPE_LABEL[b.leave_type]}
            </div>
            <div className="mt-1 font-serif text-2xl text-ink">{b.remaining}</div>
            <div className="text-xs text-brown-500">
              of {b.entitlement} per {b.period_unit} · {b.used} used
            </div>
          </div>
        ))}
      </div>

      <form className="card space-y-4 p-4" onSubmit={submit}>
        <h2 className="font-serif text-lg text-ink">Apply for leave</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label">Leave type</label>
            <select
              className="input"
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveType)}
            >
              {LEAVE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {LEAVE_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">From</label>
            <input
              type="date"
              className="input"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                if (leaveType === 'short') setToDate(e.target.value);
              }}
            />
          </div>
          <div>
            <label className="label">To</label>
            <input
              type="date"
              className="input"
              value={toDate}
              disabled={leaveType === 'short'}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Reason</label>
            <input
              className="input"
              value={reason}
              placeholder="Family matter, medical appointment…"
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>
        <div className="flex items-center justify-between">
          <p className="text-xs text-brown-500">
            Requests go to your supervisor first, then to a manager for final approval. Days beyond
            your balance are recorded as unpaid.
          </p>
          <button className="btn-gold" disabled={saving}>
            {saving ? 'Submitting…' : 'Submit request'}
          </button>
        </div>
      </form>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        {canApproveLeave && (
          <div>
            <label className="label">Show</label>
            <select
              className="input"
              value={scope}
              onChange={(e) => setScope(e.target.value as 'mine' | 'team')}
            >
              <option value="team">Everyone</option>
              <option value="mine">Only mine</option>
            </select>
          </div>
        )}
        <div>
          <label className="label">Status</label>
          <select
            className="input"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All</option>
            {LEAVE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LEAVE_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn-ghost" onClick={() => void load()}>
          Refresh
        </button>
      </div>

      {loadError && <div className="card border-red-200 p-4 text-sm text-red-600">{loadError}</div>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-brown-100 text-left text-xs uppercase tracking-wide text-brown-500">
              {['Employee', 'Type', 'Dates', 'Days', 'Status', 'Approvals', ''].map((h) => (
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
                  No leave requests yet
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-brown-50 align-top hover:bg-paper-soft">
                <td className="px-3 py-2">
                  <div className="font-medium text-ink">{r.employee_name ?? '—'}</div>
                  <div className="text-xs text-brown-500">
                    {r.employee_code ?? ''} {r.job_title ? `· ${r.job_title}` : ''}
                  </div>
                </td>
                <td className="px-3 py-2 text-ink-muted">{LEAVE_TYPE_LABEL[r.leave_type]}</td>
                <td className="whitespace-nowrap px-3 py-2 text-ink-muted">
                  {r.from_date} → {r.to_date}
                  <div className="text-xs text-brown-500">{r.reason}</div>
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-ink">
                  {r.days}
                  {Number(r.unpaid_days) > 0 && (
                    <span className="block text-xs text-brown-600">{r.unpaid_days} unpaid</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${LEAVE_STATUS_TONE[r.status]}`}
                  >
                    {LEAVE_STATUS_LABEL[r.status]}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs text-brown-500">
                  <div>Supervisor: {r.supervisor_by ?? '—'}</div>
                  <div>Manager: {r.manager_by ?? '—'}</div>
                  {(r.supervisor_note || r.manager_note) && (
                    <div className="text-brown-600">{r.manager_note ?? r.supervisor_note}</div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap justify-end gap-1">
                    {canDecide(r) && (
                      <>
                        <button
                          className="btn-ghost !px-2 !py-1 text-xs"
                          onClick={() => void decide(r, 'approve')}
                        >
                          Approve
                        </button>
                        <button
                          className="btn-ghost !px-2 !py-1 text-xs text-brown-600"
                          onClick={() => void decide(r, 'reject')}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {r.status.startsWith('pending') && (
                      <button
                        className="btn-ghost !px-2 !py-1 text-xs text-brown-600"
                        onClick={() => void cancel(r)}
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
