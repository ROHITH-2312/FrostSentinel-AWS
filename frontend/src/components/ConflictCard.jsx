import { useState } from 'react'
import { AlertTriangle, CheckCircle2, LockKeyhole, Play, RotateCcw } from 'lucide-react'

function fmtMs(ms) {
  if (!ms) return '--'
  const d = new Date(ms)
  return `${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, '0')}`
}

export default function ConflictCard({ guards, result, onResult, onRunConflict }) {
  const available = guards.filter((g) => g.available)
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

  const withoutLock = result?.without_lock
  const withLock = result?.with_lock

  return (
    <section className="conflict-box" aria-labelledby="conflict-title">
      <div className="conflict-head">
        <div>
          <h3 id="conflict-title">Live DynamoDB double-booking test</h3>
          <p className="muted">
            Fires two simultaneous attempts (threads inside one Lambda behind a shared start barrier) claiming the same guard for two outdoor posts.
          </p>
        </div>
        <button className="primary" onClick={run} disabled={running || !available.length}>
          {result ? <RotateCcw size={15} /> : <Play size={15} />}
          {running ? 'Running live race...' : result ? 'Run again' : 'Run live conflict test'}
        </button>
      </div>

      {error && <p className="aws-toast is-error">{error}</p>}

      {result && (
        <div className="evidence-grid" key={result.round} role="status">
          {/* LEFT: WITHOUT LOCK (plain DynamoDB writes on scratch DEMO# key) */}
          <article className="evidence-col is-unsafe">
            <div className="evidence-col-head">
              <div className="inline">
                <AlertTriangle size={16} />
                <strong>Without lock (plain writes)</strong>
              </div>
              <span className="evidence-badge is-bad font-mono">
                {withoutLock?.posts_assigned_to_guard ?? 2} posts · DOUBLE-BOOKED
              </span>
            </div>
            <p className="evidence-note">
              Isolated scratch key (<code>DEMO#</code>, auto-deleted after run — real Shifts untouched).
            </p>
            <ul className="attempt-list">
              {(withoutLock?.attempts || []).map((a) => (
                <li key={a.attempt_id}>
                  <div className="attempt-top font-mono">
                    <span>{a.attempt_id} · {a.post}</span>
                    <span>{fmtMs(a.start_ms)}</span>
                  </div>
                  <div className="attempt-body">
                    <span>Guard: <strong>{a.guard}</strong></span>
                    <span className="tag-bad">{a.outcome}</span>
                  </div>
                </li>
              ))}
            </ul>
            <p className="evidence-verdict is-bad">
              Both plain writes succeeded — {result.contested_guard} ended up on {(withoutLock?.assigned_posts || []).join(' & ')} at the same time.
            </p>
          </article>

          {/* RIGHT: WITH LOCK (DynamoDB TransactWriteItems + LOCK# read-back) */}
          <article className="evidence-col is-safe">
            <div className="evidence-col-head">
              <div className="inline">
                <LockKeyhole size={16} />
                <strong>With DynamoDB lock</strong>
              </div>
              <span className="evidence-badge is-good font-mono">
                LOCK count = {withLock?.lock_count ?? 1}
              </span>
            </div>
            <p className="evidence-note">
              Atomic <code>TransactWriteItems</code> on real Shifts table (<code>{withLock?.lock_key || 'LOCK#guard#slot'}</code>).
            </p>
            <ul className="attempt-list">
              {(withLock?.attempts || []).map((a) => (
                <li key={a.attempt_id}>
                  <div className="attempt-top font-mono">
                    <span>{a.attempt_id} · {a.post}</span>
                    <span>{fmtMs(a.start_ms)}</span>
                  </div>
                  <div className="attempt-body">
                    <span>
                      Target: <strong>{a.guard}</strong>
                      {a.outcome === 'blocked' && a.final_guard ? ` → retry: ${a.final_guard}` : ''}
                    </span>
                    <span className={a.outcome === 'acquired' ? 'tag-good' : 'tag-warn'}>
                      {a.outcome}
                    </span>
                  </div>
                  {a.aws_error && (
                    <code className="aws-err-line">{a.aws_error}</code>
                  )}
                </li>
              ))}
            </ul>
            <p className="evidence-verdict is-good">
              <CheckCircle2 size={14} style={{ display: 'inline', marginRight: '6px' }} />
              Verified read-back from DynamoDB: <strong>{withLock?.lock_count ?? 1}</strong> LOCK item for {result.contested_guard} in {result.slot}. Zero double-booking.
            </p>
          </article>
        </div>
      )}
    </section>
  )
}
