import { RotateCcw } from 'lucide-react'
import { LEVELS, timeRange } from '../shift'

export default function WeatherBar({
  slots,
  extreme,
  onSetColdWave,
  onOverride,
  manual,
  variant = 'hero',
}) {
  const isCompact = variant === 'compact'

  if (isCompact) {
    return (
      <section className="solid-panel compact-strip" aria-labelledby="forecast-strip-title">
        <div className="strip-top">
          <div className="inline heading" style={{ flexWrap: 'wrap' }}>
            <h2 id="forecast-strip-title">Overnight forecast</h2>
            <span className={'source-pill font-mono ' + (extreme ? 'is-sim' : 'is-live')}>
              {extreme ? 'SIMULATED' : 'LIVE OPEN-METEO'}
            </span>
          </div>

          <div className="mode-segments" role="group" aria-label="Forecast mode">
            <button
              type="button"
              aria-pressed={!extreme}
              onClick={() => { if (extreme) onSetColdWave(false) }}
            >
              Live forecast
            </button>
            <button
              type="button"
              aria-pressed={extreme}
              onClick={() => { if (!extreme) onSetColdWave(true) }}
            >
              Simulated cold wave
            </button>
          </div>
        </div>

        <div className="strip-grid">
          {slots.map((s, i) => (
            <article className={'strip-slot ' + s.label} key={s.slot}>
              <div className="strip-slot-head">
                <span className="font-mono strip-time">{timeRange(s.slot)}</span>
                <strong className="font-mono strip-temp">{s.feels_like_c.toFixed(1)}°C</strong>
              </div>
              <div className="intensity">
                <label className={'level ' + s.label} title={'Change severity for ' + s.slot}>
                  <i className="dot" /> {s.label} · {s.max_outdoor_hours ?? 2}h cap
                  <select
                    aria-label={'Override cold severity for ' + s.slot}
                    value={s.overridden ? s.label : 'Default'}
                    onChange={(e) => onOverride(i, e.target.value)}
                  >
                    <option value="Default">Auto · {s.auto}</option>
                    {LEVELS.filter((level) => level !== s.auto).map((level) => (
                      <option key={level}>{level}</option>
                    ))}
                  </select>
                </label>
                {s.overridden && (
                  <button
                    className="reset-one"
                    title="Reset severity"
                    aria-label={'Reset severity for ' + s.slot}
                    onClick={() => onOverride(i, 'Default')}
                  >
                    <RotateCcw size={12} />
                    <span>Edited</span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>

        <p className="weather-rule-strip">
          Thresholds are configurable planning assumptions, not medical advice.
        </p>
      </section>
    )
  }

  return (
    <section className="solid-panel hero-weather" aria-labelledby="forecast-title">
      <div className="forecast-top">
        <div className="inline heading" style={{ flexWrap: 'wrap' }}>
          <h2 id="forecast-title">Overnight forecast</h2>
          <span className={'source-pill font-mono ' + (extreme ? 'is-sim' : 'is-live')}>
            {extreme ? 'SIMULATED' : 'LIVE OPEN-METEO'}
          </span>
        </div>
        <span className="muted font-mono hero-rule-tag">22:00 – 06:00 · °C</span>
      </div>

      <div className="windows">
        {slots.map((s, i) => (
          <article className="slot" key={s.slot}>
            <div className="slot-inner">
              <div className="when font-mono">{timeRange(s.slot)}</div>
              <div className="reading" aria-label={`Feels like ${s.feels_like_c.toFixed(1)}°C`}>
                <span key={s.feels_like_c}>{s.feels_like_c.toFixed(1)}°</span>
                <i aria-hidden="true" className={'weather-icon ' + s.icon} />
              </div>
              <div className="intensity">
                <label className={'level ' + s.label} title={'Change severity for ' + s.slot}>
                  <i className="dot" /> {s.label} · {s.max_outdoor_hours ?? 2}h cap
                  <select
                    aria-label={'Override cold severity for ' + s.slot}
                    value={s.overridden ? s.label : 'Default'}
                    onChange={(e) => onOverride(i, e.target.value)}
                  >
                    <option value="Default">Auto · {s.auto}</option>
                    {LEVELS.filter((level) => level !== s.auto).map((level) => (
                      <option key={level}>{level}</option>
                    ))}
                  </select>
                </label>
                {s.overridden && (
                  <button
                    className="reset-one"
                    title="Reset severity"
                    aria-label={'Reset severity for ' + s.slot}
                    onClick={() => onOverride(i, 'Default')}
                  >
                    <RotateCcw size={13} />
                    <span>Edited</span>
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>

      <p className="weather-rule-strip">
        Thresholds are configurable planning assumptions, not medical advice.
      </p>
      <div role="status" className="sr-only">
        {extreme ? 'Simulated cold wave' : 'Live Open-Meteo conditions'}. {manual} manual overrides.
      </div>
    </section>
  )
}
