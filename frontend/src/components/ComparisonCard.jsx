import { ArrowDownRight, BarChart3, ShieldCheck, TriangleAlert } from 'lucide-react';

export default function ComparisonCard({ comparison = null }) {
  const traditional = comparison?.traditional || {
    exposed_hours: 0,
    severe_slots: 0,
  };
  const optimized = comparison?.optimized || {
    exposed_hours: 0,
    severe_slots: 0,
  };

  const tradHours = Number(traditional.exposed_hours) || 0;
  const optHours = Number(optimized.exposed_hours) || 0;
  const tradSevere = Number(traditional.severe_slots) || 0;
  const optSevere = Number(optimized.severe_slots) || 0;

  const hoursSaved = Math.max(0, Number((tradHours - optHours).toFixed(1)));
  const severeReduced = Math.max(0, tradSevere - optSevere);
  const hoursPct = tradHours > 0 ? Math.round((hoursSaved / tradHours) * 100) : 0;
  const severePct = tradSevere > 0 ? Math.round((severeReduced / tradSevere) * 100) : 0;
  const hoursDisplay = hoursSaved > 0 ? `-${hoursSaved}h` : '0h';
  const severeDisplay = severeReduced > 0 ? `-${severeReduced}` : '0';

  const hasData = Boolean(comparison);

  return (
    <section
      aria-labelledby="comparison-card-heading"
      className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg shadow-slate-950/50 sm:p-6"
    >
      <div>
        <div className="flex items-start gap-3 border-b border-slate-800 pb-4">
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-sky-300">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="comparison-card-heading"
              className="text-base font-semibold text-slate-100 sm:text-lg"
            >
              Traditional vs. Optimized Schedule
            </h2>
            <p className="text-xs text-slate-400">
              Compares static eight-hour posts against two-hour rule-based cold rotations
            </p>
          </div>
        </div>

        {!hasData ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
            Generate a roster to compare traditional vs. optimized cold exposure
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <article className="rounded-xl border border-rose-500/30 bg-slate-950/70 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-300">
                  <TriangleAlert className="h-4 w-4" aria-hidden="true" />
                  <span>Traditional (Static)</span>
                </div>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-400">Max Exposed Hours</dt>
                    <dd className="font-mono font-bold text-rose-200">
                      {tradHours}h
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-400">Severe Slots / Guard</dt>
                    <dd className="font-mono font-bold text-rose-200">
                      {tradSevere}
                    </dd>
                  </div>
                </dl>
              </article>

              <article className="rounded-xl border border-emerald-500/35 bg-slate-950/70 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Optimized (2h Rotation)</span>
                </div>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-400">Max Exposed Hours</dt>
                    <dd className="font-mono font-bold text-emerald-200">
                      {optHours}h
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-400">Severe Slots / Guard</dt>
                    <dd className="font-mono font-bold text-emerald-200">
                      {optSevere}
                    </dd>
                  </div>
                </dl>
              </article>
            </div>

            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 text-sky-100">
              <div className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                <ArrowDownRight className="h-4 w-4 text-sky-300" aria-hidden="true" />
                <span>Exposure Reduction Breakdown</span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-sky-500/20 bg-slate-950/60 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Outdoor Peak
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-sky-200">
                    {hoursDisplay}{' '}
                    <span className="text-xs font-normal text-sky-300">
                      ({hoursPct}% lower)
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {tradHours}h static → {optHours}h rotated
                  </p>
                </div>

                <div className="rounded-lg border border-sky-500/20 bg-slate-950/60 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Severe Slots / Guard
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-sky-200">
                    {severeDisplay}{' '}
                    <span className="text-xs font-normal text-sky-300">
                      ({severePct}% lower)
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {tradSevere} static → {optSevere} rotated
                  </p>
                </div>

                <div className="rounded-lg border border-sky-500/20 bg-slate-950/60 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Continuous Limit
                  </p>
                  <p className="mt-1 font-mono text-base font-bold text-emerald-300">
                    2h max
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Scheduled warm-up breaks between outdoor slots
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <p className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
        Rule-based rotation limits continuous outdoor exposure; does not eliminate cold risk
      </p>
    </section>
  );
}
