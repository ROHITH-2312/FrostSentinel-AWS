import { useState } from 'react';
import {
  AlertTriangle,
  CloudSnow,
  ShieldCheck,
  Sparkles,
  ThermometerSnowflake,
} from 'lucide-react';

const LABEL_CONFIG = {
  Normal: {
    badgeClass:
      'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    cardAccent: 'border-emerald-500/30',
    Icon: ShieldCheck,
    rangeHintC: '>12°C',
    rangeHintF: '>53.6°F',
  },
  Cold: {
    badgeClass:
      'bg-orange-500/15 text-orange-300 border-orange-500/40',
    cardAccent: 'border-orange-500/35',
    Icon: CloudSnow,
    rangeHintC: '6-12°C',
    rangeHintF: '42.8-53.6°F',
  },
  Severe: {
    badgeClass:
      'bg-rose-500/15 text-rose-300 border-rose-500/40',
    cardAccent: 'border-rose-500/40',
    Icon: AlertTriangle,
    rangeHintC: '<6°C',
    rangeHintF: '<42.8°F',
  },
};

const VALID_LABELS = ['Normal', 'Cold', 'Severe'];

export default function WeatherBar({
  forecastSlots = [],
  coldWaveOn = false,
  onToggleColdWave = () => {},
  onOverrideSlot = () => {},
}) {
  const [unit, setUnit] = useState('C');
  const slots = Array.isArray(forecastSlots) ? forecastSlots : [];

  const formatTemp = (celsius) => {
    if (typeof celsius !== 'number') return `--°${unit}`;
    return unit === 'F'
      ? `${((celsius * 9) / 5 + 32).toFixed(1)}°F`
      : `${celsius.toFixed(1)}°C`;
  };

  const coldestSlot = slots.reduce((min, item) => {
    if (typeof item?.feels_like_c !== 'number') return min;
    if (!min || item.feels_like_c < min.feels_like_c) return item;
    return min;
  }, null);

  const labelCounts = slots.reduce(
    (acc, item) => {
      const lbl = VALID_LABELS.includes(item?.label) ? item.label : 'Cold';
      acc[lbl] += 1;
      if (item?.overridden) acc.overridden += 1;
      return acc;
    },
    { Normal: 0, Cold: 0, Severe: 0, overridden: 0 }
  );

  return (
    <section
      aria-labelledby="weather-bar-heading"
      className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg shadow-slate-950/50 sm:p-6"
    >
      <div className="flex flex-col gap-4 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-sky-300">
            <ThermometerSnowflake className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="weather-bar-heading"
              className="text-base font-semibold text-slate-100 sm:text-lg"
            >
              Overnight Weather Forecast
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400 sm:text-xs">
              Four-slot night window from 22:00 to 06:00
            </p>
          </div>
        </div>

        <div className="flex flex-col items-stretch gap-2 sm:items-end">
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 transition-colors ${
              coldWaveOn
                ? 'border-rose-500/60 bg-rose-950/60'
                : 'border-blue-800/70 bg-blue-950/60'
            }`}
          >
            <div className="flex items-center gap-2">
              {coldWaveOn ? (
                <AlertTriangle className="h-4 w-4 text-rose-300" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4 text-blue-300" aria-hidden="true" />
              )}
              <span
                id="cold-wave-switch-label"
                className={`text-sm font-medium ${
                  coldWaveOn ? 'text-rose-100' : 'text-blue-100'
                }`}
              >
                Cold Advisory
              </span>
            </div>

            <div
              role="group"
              aria-labelledby="cold-wave-switch-label"
              className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => onToggleColdWave(false)}
                aria-pressed={!coldWaveOn}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                  !coldWaveOn
                    ? 'bg-blue-800 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => onToggleColdWave(true)}
                aria-pressed={Boolean(coldWaveOn)}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
                  coldWaveOn
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Extreme
              </button>
            </div>
          </div>

          <div
            role="group"
            aria-label="Temperature unit"
            className="inline-flex self-end rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setUnit('C')}
              aria-pressed={unit === 'C'}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                unit === 'C'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              °C
            </button>
            <button
              type="button"
              onClick={() => setUnit('F')}
              aria-pressed={unit === 'F'}
              className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                unit === 'F'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              °F
            </button>
          </div>
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-400 sm:text-sm">
        Weather-aware scheduling optimizes two-hour outdoor duty rotations
      </p>

      {slots.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
          No overnight forecast slots available yet. Refresh forecast data to populate the 4 night blocks
        </div>
      ) : (
        <>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {slots.map((item, idx) => {
            const slotName = item?.slot || `Slot ${idx + 1}`;
            const label = VALID_LABELS.includes(item?.label)
              ? item.label
              : 'Cold';
            const config = LABEL_CONFIG[label];
            const BadgeIcon = config.Icon;
            const tempText = formatTemp(item?.feels_like_c);
            const rangeHint =
              unit === 'F' ? config.rangeHintF : config.rangeHintC;
            const selectId = `override-slot-${idx}`;

            return (
              <article
                key={slotName}
                className={`flex flex-col justify-between gap-3 rounded-xl border bg-slate-950/70 p-4 transition-colors ${config.cardAccent}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      {slotName}
                    </p>
                    <p className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
                      {tempText}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Feels-like ({rangeHint})
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${config.badgeClass}`}
                    >
                      <BadgeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{label}</span>
                    </span>

                    {item?.overridden && (
                      <span className="rounded-md border border-sky-500/40 bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-300">
                        Overridden
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor={selectId}
                      className="text-xs text-slate-400"
                    >
                      Override:
                    </label>
                    <select
                      id={selectId}
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        onOverrideSlot(slotName, e.target.value);
                      }}
                      aria-label={`Override cold severity for ${slotName}`}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-medium text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      <option value="">Select</option>
                      {VALID_LABELS.filter((option) => option !== label).map(
                        (option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        )
                      )}
                    </select>

                    <button
                      type="button"
                      onClick={() => onOverrideSlot(slotName, 'Default')}
                      disabled={!item?.overridden}
                      aria-label={`Reset ${slotName} to default severity`}
                      className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:border-sky-500/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Default
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-800 pt-5 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Coldest Window
                </p>
                <p className="mt-1.5 text-lg font-bold text-sky-300">
                  {coldestSlot ? formatTemp(coldestSlot.feels_like_c) : `--°${unit}`}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {coldestSlot
                    ? `${coldestSlot.slot} (${coldestSlot.label})`
                    : 'No temperature data'}
                </p>
              </div>

              <div className="text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Manual Overrides
                </p>
                <p className="mt-1.5 font-mono text-sm font-semibold text-slate-200">
                  {labelCounts.overridden} active
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3 text-xs font-semibold">
              <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                Normal: {labelCounts.Normal}
              </span>
              <span className="rounded-md border border-orange-500/40 bg-orange-500/15 px-2 py-0.5 text-orange-300">
                Cold: {labelCounts.Cold}
              </span>
              <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-rose-300">
                Severe: {labelCounts.Severe}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Rotation &amp; Break Policy
            </p>
            <ul className="mt-4 space-y-2.5 text-xs text-slate-300">
              <li>
                <span className="font-semibold text-emerald-300">Normal:</span>{' '}
                Standard outdoor post rotation
              </li>
              <li>
                <span className="font-semibold text-orange-300">Cold:</span>{' '}
                Two-hour outdoor duty cap
              </li>
              <li>
                <span className="font-semibold text-rose-300">Severe:</span>{' '}
                Two-hour max + indoor warm-up break
              </li>
            </ul>
          </div>
        </div>
        </>
      )}
    </section>
  );
}
