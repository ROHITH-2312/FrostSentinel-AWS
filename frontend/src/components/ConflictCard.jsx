import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';

export default function ConflictCard({
  onRunConflictDemo = () => {},
  conflictTrace = null,
  loading = false,
  guards = [],
}) {
  const safeGuards = Array.isArray(guards) ? guards : [];
  const [guardA, setGuardA] = useState('');
  const [guardB, setGuardB] = useState('');
  const [error, setError] = useState('');
  const reqA = conflictTrace?.request_a;
  const reqB = conflictTrace?.request_b;
  const steps = Array.isArray(conflictTrace?.steps) ? conflictTrace.steps : [];

  const handleSimulate = () => {
    if (safeGuards.length > 0 && (!guardA || !guardB)) {
      setError(
        'Please select both Supervisor A Guard and Supervisor B Guard before simulating'
      );
      return;
    }
    setError('');
    onRunConflictDemo(guardA, guardB);
  };

  return (
    <section
      aria-labelledby="conflict-card-heading"
      className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg shadow-slate-950/50 sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-sky-300">
            <GitBranch className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="conflict-card-heading"
              className="text-base font-semibold text-slate-100 sm:text-lg"
            >
              Atomic Assignment &amp; Conflict Safety
            </h2>
            <p className="text-xs text-slate-400">
              Demonstrates DynamoDB conditional locking when two supervisors assign the same slot simultaneously
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSimulate}
          disabled={loading}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2.5 text-sm font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Simulating Race...</span>
            </>
          ) : (
            <>
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>Simulate Double-Booking Conflict</span>
            </>
          )}
        </button>
      </div>

      {safeGuards.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="conflict-guard-a"
              className="block text-xs font-medium text-slate-300"
            >
              Supervisor A Guard
            </label>
            <select
              id="conflict-guard-a"
              value={guardA}
              onChange={(e) => {
                setGuardA(e.target.value);
                if (error) setError('');
              }}
              disabled={loading}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-60"
            >
              <option value="">Select Guard A</option>
              {safeGuards.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} (Risk Level: {g.risk_score ?? 0})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="conflict-guard-b"
              className="block text-xs font-medium text-slate-300"
            >
              Supervisor B Guard
            </label>
            <select
              id="conflict-guard-b"
              value={guardB}
              onChange={(e) => {
                setGuardB(e.target.value);
                if (error) setError('');
              }}
              disabled={loading}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:opacity-60"
            >
              <option value="">Select Guard B</option>
              {safeGuards.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} (Risk Level: {g.risk_score ?? 0})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-6 flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-8 text-sm text-slate-300">
          <Loader2 className="h-6 w-6 animate-spin text-sky-400" aria-hidden="true" />
          <span>Running concurrent conditional write simulation...</span>
        </div>
      ) : !conflictTrace ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
          Click <strong className="text-slate-200">Simulate Double-Booking Conflict</strong> to inspect how DynamoDB conditional checks prevent double-booking
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Request A */}
            <article className="rounded-xl border border-emerald-500/35 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Request A
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>{reqA?.status || 'Lock Acquired'}</span>
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-slate-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>{reqA?.result || 'Assigned'}</span>
              </div>

              <p className="mt-1.5 text-xs text-slate-300">
                Guard:{' '}
                <strong className="text-white">
                  {reqA?.guard || 'Assigned Guard'}
                </strong>
              </p>
            </article>

            {/* Request B */}
            <article className="rounded-xl border border-amber-500/35 bg-slate-950/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Request B
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>{reqB?.status || 'ConditionalCheckFailed'}</span>
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-sky-300">
                <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5">
                  {reqB?.retry || 'Auto-Retried'}
                </span>
                <span aria-hidden="true">→</span>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-slate-100">
                  <ShieldCheck className="h-4 w-4 text-sky-400" aria-hidden="true" />
                  <span>{reqB?.result || 'Next Guard Assigned'}</span>
                </span>
              </div>

              <p className="mt-1.5 text-xs text-slate-300">
                Guard:{' '}
                <strong className="text-white">
                  {reqB?.guard || 'Next Available Guard'}
                </strong>
              </p>
            </article>
          </div>

          {steps.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Execution Trace
              </h3>
              <ol className="mt-2.5 space-y-2">
                {steps.map((step, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-2.5 text-xs text-slate-300 sm:text-sm"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-sky-500/40 bg-sky-500/15 font-mono text-[11px] font-semibold text-sky-300">
                      {index + 1}
                    </span>
                    <span className="pt-0.5">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
