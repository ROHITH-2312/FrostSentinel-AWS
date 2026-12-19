import { Clock3, UsersRound } from 'lucide-react'
import { timeRange } from '../shift'

function Metric({label, before, after, suffix = ''}) {
  const reduction = before ? Math.round((1 - after/before)*100) : 0
  return <div className="metric">
    <h3>{label}</h3>
    <div className="big-number">{reduction ? reduction+'% lower' : 'No change'}</div>
    {[before, after].map((n,i) => <div className="comparison-bar" key={i}>
      <span>{i === 0 ? 'Fixed post' : 'Rotation'}</span>
      <div><i style={{width: n / Math.max(before, after, 1) * 100 + '%'}}/></div>
      <strong>{n}{suffix}</strong>
    </div>)}
  </div>
}

export default function ComparisonCard({comparison, history, onRoster}) {
  const {traditional:a, optimized:b} = comparison
  return <section className="glass surface" aria-labelledby="schedule-title">
    <div className="surface-header">
      <div>
        <h2 id="schedule-title">Fixed post vs. rotation</h2>
        <p>Compare one eight-hour post with two-hour outdoor rotations.</p>
      </div>
      <button className="ghost" onClick={onRoster}><UsersRound size={16}/>View roster</button>
    </div>
    <div className="comparison">
      <Metric label="Peak outdoor hours per guard" before={a.exposed_hours} after={b.exposed_hours} suffix="h"/>
      <Metric label="Estimated severe slots per guard" before={a.severe_slots} after={b.severe_slots} />
    </div>
    <p className="hint inline"><Clock3 size={17}/>The rotation limit applies to one continuous period outside. Total exposure can span multiple periods.</p>
    {history.length > 0 && <div className="log">
      <h3>Absence cover</h3>
      {history.map(r => <div key={r.absent}>
        <span>{r.post} · {timeRange(r.window.slot)}</span>
        <span>{r.absent} absent</span>
        <strong>{r.replacement || 'Uncovered'}</strong>
      </div>)}
    </div>}
  </section>
}
