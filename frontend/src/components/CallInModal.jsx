import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  ShieldAlert,
  ThermometerSnowflake,
  UserCheck,
  X,
} from 'lucide-react';

const DEFAULT_GATES = [
  'North Gate (Outdoor)',
  'South Gate (Outdoor)',
  'East Perimeter (Outdoor)',
  'West Gate (Outdoor)',
];

export default function CallInModal({
  guards = [],
  gates = DEFAULT_GATES,
  selectedGuard = '',
  onReportUnavailable = () => {},
  lastResult = null,
  isOpen = false,
  onClose = () => {},
}) {
  const safeGuards = Array.isArray(guards) ? guards : [];
  const safeGates =
    Array.isArray(gates) && gates.length > 0 ? gates : DEFAULT_GATES;
  const [guardId, setGuardId] = useState(selectedGuard || '');
  const [gate, setGate] = useState('');
  const [showSelect, setShowSelect] = useState(false);
  const [showGateSelect, setShowGateSelect] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  const handleClose = () => {
    setShowSelect(false);
    setShowGateSelect(false);
    setGuardId('');
    setGate('');
    setError('');
    onClose();
  };

  useEffect(() => {
    if (!isOpen) {
      setShowSelect(false);
      setShowGateSelect(false);
      setGate('');
      return;
    }
    setGuardId(selectedGuard || '');
    setGate('');
    setShowSelect(Boolean(selectedGuard));
    setShowGateSelect(false);
    setError('');
  }, [isOpen, selectedGuard]);

  useEffect(() => {
    if (!isOpen) return undefined;

    previousFocusRef.current = document.activeElement;

    const getFocusable = () => {
      if (!dialogRef.current) return [];
      return Array.from(
        dialogRef.current.querySelectorAll(
          'button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
    };

    const focusTimer = setTimeout(() => {
      const focusable = getFocusable();
      if (focusable.length > 0) {
        focusable[0].focus();
      }
    }, 0);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab') {
        const focusable = getFocusable();
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      if (
        previousFocusRef.current &&
        typeof previousFocusRef.current.focus === 'function'
      ) {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedGuardObj = safeGuards.find((g) => g?.id === guardId);
  const isSelectedUnavailable = selectedGuardObj?.available === false;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!guardId) {
      setError('Please select a guard before reporting unavailability');
      return;
    }
    if (!gate) {
      setError('Please select a gate/post for the replacement');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await Promise.resolve(onReportUnavailable(guardId, gate));
      setGuardId('');
      setGate('');
    } catch (err) {
      setError(
        err?.message || 'Unable to re-plan shift right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackdropClick = (event) => {
    if (event.target === event.currentTarget) {
      handleClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="callin-modal-title"
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div
        ref={dialogRef}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl shadow-slate-950 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-300">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="callin-modal-title"
                className="text-lg font-semibold text-slate-100"
              >
                Guard Sick Call-In &amp; Minimal Re-Plan
              </h2>
              <p className="text-xs text-slate-400">
                Select the unavailable guard to trigger an automated rule-based replacement
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {safeGuards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-4 text-sm text-slate-400">
              No guards are loaded in the roster. Seed or load guards first
            </div>
          ) : (
            <div>
              <label
                htmlFor="callin-guard-select"
                className="block text-sm font-medium text-slate-200"
              >
                1. Pick Guard Calling In Sick
              </label>

              {!showSelect ? (
                <button
                  type="button"
                  onClick={() => setShowSelect(true)}
                  disabled={submitting}
                  className="mt-1.5 flex w-full cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-sky-500/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-60"
                >
                  Select
                </button>
              ) : (
                <select
                  id="callin-guard-select"
                  value={guardId}
                  onChange={(e) => setGuardId(e.target.value)}
                  disabled={submitting}
                  autoFocus
                  className={`mt-1.5 w-full rounded-xl border bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 disabled:opacity-60 ${
                    isSelectedUnavailable
                      ? 'border-rose-500/70 focus-visible:ring-rose-400'
                      : 'border-slate-700 focus-visible:ring-sky-400'
                  }`}
                >
                  <option value="">Select a guard</option>
                  {safeGuards.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} (Risk Level: {g.risk_score ?? 0}, Exposed: {g.exposed_hours ?? 0}h)
                      {g.available === false ? ' [Unavailable]' : ''}
                    </option>
                  ))}
                </select>
              )}

              {isSelectedUnavailable && (
                <div
                  role="alert"
                  className="mt-2.5 flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3.5 py-2.5 text-sm font-medium text-rose-200"
                >
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-rose-400"
                    aria-hidden="true"
                  />
                  <span>
                    Warning: {selectedGuardObj?.name || 'This guard'} is already marked unavailable
                  </span>
                </div>
              )}

              <div className="mt-4">
                <label
                  htmlFor="callin-gate-select"
                  className="block text-sm font-medium text-slate-200"
                >
                  2. Pick Gate / Post
                </label>

                {!showGateSelect ? (
                  <button
                    type="button"
                    onClick={() => setShowGateSelect(true)}
                    disabled={submitting}
                    className="mt-1.5 flex w-full cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-sky-500/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-60"
                  >
                    Select
                  </button>
                ) : (
                  <select
                    id="callin-gate-select"
                    value={gate}
                    onChange={(e) => setGate(e.target.value)}
                    disabled={submitting}
                    autoFocus
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-60"
                  >
                    <option value="">Select a gate</option>
                    {safeGates.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || safeGuards.length === 0}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Re-planning affected slots...</span>
              </>
            ) : (
              <span>Report Guard Unavailable</span>
            )}
          </button>
        </form>

        {lastResult && (
          <div className="mt-5 space-y-4 border-t border-slate-800 pt-5">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Minimal Re-plan: {lastResult.slots_updated ?? 0} slots updated,{' '}
                  {lastResult.slots_untouched ?? 'others'} untouched
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm text-slate-200">
                <UserCheck className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
                <span>
                  Replacement Guard:{' '}
                  <strong className="text-white">
                    {lastResult.replacement_guard || 'Unassigned'}
                  </strong>
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-950/90 p-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>SNS Email Preview</span>
                </div>
                <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                  Auto-dispatched
                </span>
              </div>

              {lastResult.email_preview?.subject && (
                <p className="mt-3 text-sm font-semibold text-slate-100">
                  {lastResult.email_preview.subject}
                </p>
              )}

              <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-slate-400">Guard</dt>
                  <dd className="mt-0.5 font-medium text-slate-100">
                    {lastResult.replacement_guard || lastResult.guard_name || 'N/A'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Post</dt>
                  <dd className="mt-0.5 font-medium text-slate-100">
                    {lastResult.post || 'North Gate'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Feels-Like</dt>
                  <dd className="mt-0.5 flex items-center gap-1 font-medium text-sky-300">
                    <ThermometerSnowflake className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {typeof lastResult.feels_like_c === 'number'
                        ? `${lastResult.feels_like_c}°C`
                        : '--°C'}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">Outdoor Limit</dt>
                  <dd className="mt-0.5 font-medium text-slate-100">
                    {lastResult.outdoor_limit_hours ?? 2}h max
                  </dd>
                </div>
                <div className="col-span-2 sm:col-span-2">
                  <dt className="text-slate-400">Warm-up Break</dt>
                  <dd className="mt-0.5 flex items-center gap-1 font-medium text-amber-300">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{lastResult.warmup_break_time || 'Scheduled after 2h'}</span>
                  </dd>
                </div>
              </dl>

              {lastResult.email_preview?.body && (
                <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                  {lastResult.email_preview.body}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
