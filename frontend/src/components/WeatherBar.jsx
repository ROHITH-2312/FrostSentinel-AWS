import { ChevronDown, CircleHelp, RotateCcw, Snowflake, ThermometerSnowflake } from 'lucide-react'
import { LEVELS, reading, temp, timeRange } from '../shift'

export default function WeatherBar({ slots, unit, setUnit, extreme, onToggle, onOverride, manual }) {
  return <section className="glass weather compact-weather" aria-labelledby="forecast-title">
    <div className="forecast-top">
      <div className="inline heading" style={{ flexWrap: 'wrap' }}>
        <h2 id="forecast-title">Overnight forecast</h2>
        <span className={'source-pill font-mono ' + (extreme ? 'is-sim' : 'is-live')}>
          {extreme ? 'SIMULATED COLD WAVE' : 'LIVE OPEN-METEO'}
        </span>
      </div>
      <div className="weather-actions">
        <button className="switch" role="switch" aria-checked={extreme} title="Write a simulated severe cold forecast to DynamoDB and re-run the real Lambda planner." onClick={onToggle}>
          Simulate cold wave<span className="track"><i/></span>
        </button>
        <i className="separator"/>
        <div className="segments" role="group" aria-label="Temperature unit">
          {['C','F'].map(u => <button key={u} aria-pressed={u === unit} onClick={() => setUnit(u)}>°{u}</button>)}
        </div>
      </div>
    </div>
    <div className="windows">
      {slots.map((s, i) => <article className="slot" key={s.slot}>
        <div className="slot-inner">
          <div className="when font-mono">{timeRange(s.slot)}</div>
          <div className="reading" aria-label={'Feels like ' + temp(s.feels_like_c, unit)}>
            <span key={unit + s.feels_like_c}>{reading(s.feels_like_c, unit)}°</span>
            <i aria-hidden="true" className={'weather-icon ' + s.icon}/>
          </div>
          <div className="intensity">
            <label className={'level ' + s.label} title={'Change severity for ' + s.slot}>
              <i className="dot" /> {s.label} · {s.max_outdoor_hours ?? 2}h cap <ChevronDown size={14}/>
              <select aria-label={'Override cold severity for ' + s.slot} value={s.overridden ? s.label : 'Default'}
                onChange={e => onOverride(i, e.target.value)}>
                <option value="Default">Auto · {s.auto}</option>
                {LEVELS.filter(level => level !== s.auto).map(level => <option key={level}>{level}</option>)}
              </select>
            </label>
            {s.overridden && <button className="reset-one" title="Reset severity" aria-label={'Reset severity for ' + s.slot}
              onClick={() => onOverride(i,'Default')}><RotateCcw size={14}/><span>Edited</span></button>}
          </div>
        </div>
      </article>)}
    </div>
    <p className="weather-rule-strip">
      Configurable planning assumptions: <strong>Normal (&gt;12°C)</strong> 4h outdoor cap · <strong>Cold (6–12°C)</strong> &amp; <strong>Severe (&lt;6°C)</strong> 2h continuous cap.
    </p>
    <div role="status" className="sr-only">{extreme ? 'Simulated cold wave' : 'Live Open-Meteo conditions'}. {manual} manual overrides. {slots.map(s => s.slot + ' ' + temp(s.feels_like_c, unit) + ' ' + s.label).join(', ')}</div>
  </section>
}

const policy = [
  'Use the standard outdoor rotation.',
  'Limit each outdoor rotation to two hours.',
  'Plan an indoor warm-up break after a maximum of two hours outside.',
]

function TemperaturePlot({ slots, unit }) {
  const points = slots.map((s,i) => ({ x: 100+200*i, y: 142 - 7.6*s.feels_like_c }))
  const path = points.map(({x,y},i) => i === 0 ? 'M'+x+' '+y : ' C'+(x-115)+' '+points[i-1].y+' '+(x-85)+' '+y+' '+x+' '+y).join('')
  return <div className="chart">
    <svg viewBox="0 0 800 190" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="ice" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#82c6ff" stopOpacity=".37" />
          <stop offset="1" stopColor="#82c6ff" stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={path + ' V190 H100 Z'} fill="url(#ice)" />
      {points.map(({x,y}) => <path key={x} d={'M'+x+' '+y+' V190'} stroke="#b0d5f780" strokeDasharray="3 6" />)}
      <path d={path} stroke="#c5e6ff" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" />
    </svg>
    {points.map(({x,y}, i) => <div key={x} className="chart-mark" style={{ left:x/8+'%', top:y/1.9+'%' }}>{temp(slots[i].feels_like_c,unit)}</div>)}
    <div className="chart-labels">{slots.map(s => <span key={s.slot}>{s.slot.slice(0,5)}</span>)}</div>
  </div>
}

export function ShiftDetails({ slots, unit, manual, reset, onBack }) {
  const coldest = slots.reduce((a,b) => a.feels_like_c < b.feels_like_c ? a : b)
  const thresholds = unit === 'C' ? ['Above 12°C', '6–12°C', 'Below 6°C'] : ['Above 53.6°F','42.8–53.6°F','Below 42.8°F']
  return <>
    <div className="detail-top">
      <div>
        <div className="date"><Snowflake size={17}/>Overnight outlook</div>
        <h2 id="details-title">Shift details</h2>
      </div>
      <button className="ghost" onClick={onBack}>Back to forecast</button>
    </div>
    <div className="detail-grid glass">
      <div>
        <h3>Feels-like temperature</h3>
        <p className="muted">Each point marks the start of a two-hour window.</p>
        <TemperaturePlot slots={slots} unit={unit} />
        <p className="inline low"><ThermometerSnowflake size={20}/>Coldest window<span>{timeRange(coldest.slot)} · {temp(coldest.feels_like_c,unit)}</span></p>
      </div>
      <div>
        <h3>Rotation policy</h3>
        <p className="muted">Select a severity in the forecast to adjust the shift plan.</p>
        <div className="policy">{LEVELS.map((name,i) => {
          const n = slots.filter(s => s.label === name).length
          return <div key={name}>
            <div className={'inline ' + name}><i className="dot"/>{name}<small>{thresholds[i]}</small><span>{n} {n === 1 ? 'window' : 'windows'}</span></div>
            <p>{policy[i]}</p>
          </div>
        })}</div>
      </div>
    </div>
    <div className="notes">
      <p>Demo rules for the sample roster. Switching the cold setting clears manual changes.</p>
      {manual ? <button className="text-button" onClick={reset}><RotateCcw size={16}/>Reset {manual} {manual === 1 ? 'override' : 'overrides'}</button> : <span>No manual overrides</span>}
    </div>
  </>
}
