import { useState } from 'react'
import { CheckCircle2, LockKeyhole, Play, RotateCcw } from 'lucide-react'

export default function ConflictCard({guards, result, onResult, onRunConflict, onRoster}) {
  const available = guards.filter(g => g.available)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  async function run() {
    setRunning(true)
    setError('')
    try {
      const outcome = await onRunConflict()
      if (outcome) onResult({ ...outcome, round: (result?.round || 0) + 1 })
    } catch (err) {
      setError(err.message || 'Conflict test failed.')
    } finally {
      setRunning(false)
    }
  }
  return <section className="glass surface" aria-labelledby="conflict-title">
    <div className="surface-header">
      <div>
        <h2 id="conflict-title">Double-booking test (Live DynamoDB)</h2>
        <p>Fires two parallel AWS Lambda threads trying to lock the same guard onto two outdoor posts at the exact same instant.</p>
      </div>
      <button className="primary" onClick={run} disabled={running || !available.length}>
        {result ? <RotateCcw size={16}/> : <Play size={16}/>}
        {running ? 'Running live race...' : result ? 'Run again' : 'Run live conflict test'}
      </button>
    </div>
    {error && <p className="aws-toast is-error">{error}</p>}
    {available.length ? <>
      <div role="status">
        {result && <div className="outcome" key={result.round}>
          <div><CheckCircle2/><div><h3>{result.post_a || 'Main Gate'} secured ({result.slot})</h3><p>Request A acquired <code>LOCK#{result.first}</code> in DynamoDB and assigned {result.first}.</p></div></div>
          <div><LockKeyhole/><div><h3>Duplicate prevented</h3><p>Request B hit <code>ConditionalCheckFailed</code> for {result.first}. {result.retry ? 'Auto-retried and safely assigned ' + result.retry + ' to ' + (result.post_b || 'Parking Gate') + '.' : 'No other guard was available.'}</p></div></div>
        </div>}
      </div>
      {result && <details className="trace" open>
        <summary>Live AWS execution trace</summary>
        <ol>
          <li>Both parallel threads claim <strong>{result.first}</strong> for two outdoor posts in slot <strong>{result.slot}</strong>.</li>
          <li>Request A ({result.post_a}): DynamoDB <code>TransactWriteItems</code> succeeds (<code>LOCK_ACQUIRED</code>).</li>
          <li>Request B ({result.post_b}): DynamoDB rejects with <code>TransactionCanceledException (ConditionalCheckFailed)</code>.</li>
          <li>{result.retry ? `Request B re-reads DynamoDB and safely assigns ${result.retry} to ${result.post_b}.` : 'Retry stopped because no other guard was eligible.'}</li>
        </ol>
      </details>}
      <p className="hint">{result?.summary || 'Runs live against your DynamoDB Shifts table using TransactWriteItems.'}</p>
    </> : <div className="empty"><p>No guards are available. Reset the roster to test a conflict.</p><button className="ghost" onClick={onRoster}>View roster</button></div>}
  </section>
}
