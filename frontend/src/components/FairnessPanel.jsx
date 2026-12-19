import { AlertTriangle, Flame, Shield, Snowflake } from 'lucide-react';

export default function FairnessPanel({ guards = [] }) {
  const safeGuards = Array.isArray(guards) ? guards : [];

  const sortedGuards = [...safeGuards].sort(
    (a, b) => (Number(b?.exposed_hours) || 0) - (Number(a?.exposed_hours) || 0)
  );

  const maxHours = sortedGuards.reduce(
    (max, g) => Math.max(max, Number(g?.exposed_hours) || 0),
    0
  );
  const scaleMax = Math.max(maxHours, 1);

  return (
    <section
      aria-labelledby="fairness-panel-heading"
      className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg shadow-slate-950/50 sm:p-6"
    >
      <div>
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-sky-300">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="fairness-panel-heading"
                className="text-base font-semibold text-slate-100 sm:text-lg"
              >
                Outdoor Exposure Fairness
              </h2>
              <p className="text-xs text-slate-400">
                Sorted by total outdoor hours; highest exposure highlighted for rotation balance
              </p>
            </div>
          </div>
        </div>

        {sortedGuards.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
            No guard exposure data available yet
          </div>
        ) : (
          <ul className="mt-4 space-y-3" aria-label="Guard outdoor exposure hours">
            {sortedGuards.map((guard, index) => {
              const hours = Number(guard?.exposed_hours) || 0;
              const severeSlots = Number(guard?.severe_slots) || 0;
              const isHighest = hours > 0 && hours === maxHours;
              const widthPct = Math.min(100, Math.round((hours / scaleMax) * 100));

              return (
                <li
                  key={guard?.id || guard?.name || index}
                  className={`rounded-xl border p-3 transition-colors ${
                    isHighest
                      ? 'border-amber-500/50 bg-amber-500/5'
                      : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-100">
                        {guard?.name || `Guard ${index + 1}`}
                      </span>
                      {isHighest && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                          <Flame className="h-3 w-3" aria-hidden="true" />
                          <span>Highest</span>
                        </span>
                      )}
                      {guard?.available === false && (
                        <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                          Off-duty
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${
                          severeSlots > 0
                            ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                            : 'border-slate-700 bg-slate-800/80 text-slate-300'
                        }`}
                        title="Severe-cold slot count"
                      >
                        {severeSlots > 0 ? (
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Snowflake className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{severeSlots} severe</span>
                      </span>

                      <span className="font-mono font-semibold text-sky-300">
                        {hours}h
                      </span>
                    </div>
                  </div>

                  <div
                    className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-800"
                    role="progressbar"
                    aria-valuenow={hours}
                    aria-valuemin={0}
                    aria-valuemax={scaleMax}
                    aria-label={`${guard?.name || 'Guard'} exposed for ${hours} hours`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isHighest ? 'bg-amber-400' : 'bg-sky-400'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-400">
        Reduces cold exposure by design using configurable limits
      </p>
    </section>
  );
}
