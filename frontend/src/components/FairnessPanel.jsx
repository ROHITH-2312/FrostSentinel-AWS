import { RotateCcw, UserRoundMinus, Snowflake } from 'lucide-react'
import { useState } from 'react'

export default function FairnessPanel({guards, history, onCall, reset}) {
  const [confirm, setConfirm] = useState(false)
  const sorted = [...guards].sort((a,b) => b.exposed_hours - a.exposed_hours)
  const max = sorted[0].exposed_hours
  return <section className="glass surface" aria-labelledby="exposure-title">
    <div className="surface-header">
      <div>
        <h2 id="exposure-title">Outdoor exposure</h2>
        <p>Guards with the most outdoor hours appear first.</p>
      </div>
      {history.length > 0 && (confirm ? <div className="inline">
        <button className="ghost" onClick={() => setConfirm(false)}>Cancel</button>
        <button className="primary" onClick={() => {reset(); setConfirm(false)}}>Confirm reset</button>
      </div> : <button className="ghost" onClick={() => setConfirm(true)}><RotateCcw size={16}/> Reset roster</button>)}
    </div>
    <ul className="roster">
      {sorted.map(g => <li className={g.available ? '' : 'away'} key={g.id}>
        <div className="identity">
          <span className="initials">{g.name.split(' ').map(n => n[0]).join('')}</span>
          <div><h3>{g.name}</h3><span>Risk score {g.risk_score}</span></div>
        </div>
        <div className="exposure">
          <span className={g.exposed_hours === max ? 'peak' : ''}>{g.exposed_hours}h</span>
          <meter min="0" max="8" value={g.exposed_hours} aria-label={g.name+' outdoor hours'}/>
        </div>
        <span className="severe-count"><Snowflake size={17}/>{g.severe_slots} severe {g.severe_slots === 1 ? 'slot' : 'slots'}</span>
        {g.available ? <button className="small-button" onClick={() => onCall(g.id)} aria-label={'Report absence for ' + g.name}><UserRoundMinus size={16}/>Report absence</button> : <span className="off">Off duty</span>}
      </li>)}
    </ul>
    <p className="hint">Hours and severe slots are sample exposure totals. They include any extra time assigned to cover absences.</p>
  </section>
}
