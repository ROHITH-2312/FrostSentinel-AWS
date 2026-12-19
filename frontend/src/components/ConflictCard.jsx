import { useState } from 'react'
import { CheckCircle2, LockKeyhole, Play, RotateCcw } from 'lucide-react'
import { simulateConflict } from '../shift'

export default function ConflictCard({guards, result, onResult, onRoster}) {
  const available = guards.filter(g => g.available)
  const [a,setA] = useState(result?.a || available[0]?.id)
  const [b,setB] = useState(result?.b || available[1]?.id || available[0]?.id)
  const first = available.some(g => g.id === a) ? a : available[0]?.id
  const second = available.some(g => g.id === b) ? b : available[1]?.id || available[0]?.id
  function run() {
    const outcome = simulateConflict(guards, first, second)
    if (outcome) onResult({ ...outcome, a:first, b:second, round:(result?.round || 0)+1 })
  }
  return <section className="glass surface" aria-labelledby="conflict-title">
    <div className="surface-header">
      <div>
        <h2 id="conflict-title">Double-booking test</h2>
        <p>Two supervisors request the same North Gate post from 02:00 to 04:00.</p>
      </div>
    </div>
    {available.length ? <>
      <div className="test-controls">
        {[first,second].map((id,i) => <label key={i}>Supervisor {i === 0 ? 'A' : 'B'}
          <select value={id} onChange={e => {onResult(null); (i ? setB : setA)(e.target.value)}}>
            {available.map(g => <option key={g.id} value={g.id}>{g.name} · Risk {g.risk_score}</option>)}
          </select>
        </label>)}
        <button className="primary" onClick={run}>{result ? <RotateCcw size={16}/> : <Play size={16}/>}{result ? 'Run again' : 'Run simulation'}</button>
      </div>
      <div role="status">
        {result && <div className="outcome" key={result.round}>
          <div><CheckCircle2/><div><h3>North Gate secured</h3><p>Supervisor A assigned {result.first}. The post is locked.</p></div></div>
          <div><LockKeyhole/><div><h3>Duplicate prevented</h3><p>Supervisor B’s request for {result.second} was blocked. {result.retry ? result.retry + ' was assigned to the alternate South Gate post.' : 'No other guard was available.'}</p></div></div>
        </div>}
      </div>
      {result && <details className="trace">
        <summary>Execution trace</summary>
        <ol>
          <li>Both requests target North Gate for the same two-hour window.</li>
          <li>Request A passes the simulated DynamoDB condition <code>attribute_not_exists(assigned_guard)</code>.</li>
          <li>Request B fails with <code>ConditionalCheckFailedException</code>. North Gate keeps its first assignment.</li>
          <li>{result.retry ? 'Retry for South Gate succeeds with ' + result.retry + '.' : 'Retry stopped because no other guard is available.'}</li>
        </ol>
      </details>}
      <p className="hint">This simulation runs locally and leaves the roster unchanged.</p>
    </> : <div className="empty"><p>No guards are available. Reset the roster to test a conflict.</p><button className="ghost" onClick={onRoster}>View roster</button></div>}
  </section>
}
