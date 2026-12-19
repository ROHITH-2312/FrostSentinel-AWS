import { AlertTriangle, Building2, RefreshCw, RotateCcw, Snowflake, UserRoundMinus } from 'lucide-react'
import { temp, timeRange } from '../shift'

export default function RosterPanel({
  posts = [],
  slots = [],
  shifts = [],
  coverage = { covered: 0, total: 0 },
  unit = 'C',
  highlighted = [],
  busy = false,
  onCall,
  onGenerate,
  onReset,
}) {
  const map = new Map(shifts.map((s) => [`${s.post_id}#${s.slot}`, s]))
  const changed = new Set(highlighted)

  return (
    <section className="glass surface" aria-labelledby="roster-title">
      <div className="surface-header">
        <div>
          <h2 id="roster-title">Night roster</h2>
          <p>
            {coverage.covered} of {coverage.total} slots covered · Outdoor posts cap continuous cold stretches to 2h in Cold/Severe windows.
          </p>
        </div>
        <div className="roster-actions">
          <button className="ghost" onClick={onGenerate} disabled={busy}>
            <RefreshCw size={16} />
            <span>Re-plan</span>
          </button>
          <button className="ghost" onClick={onReset} disabled={busy}>
            <RotateCcw size={16} />
            <span>Reset demo</span>
          </button>
        </div>
      </div>

      {posts.length === 0 || slots.length === 0 ? (
        <div className="empty">
          <p>No roster loaded from AWS DynamoDB yet.</p>
          <button className="primary" onClick={onReset} disabled={busy}>
            Initialize demo roster
          </button>
        </div>
      ) : (
        <div className="roster-scroll">
          <table className="roster-table">
            <thead>
              <tr>
                <th>Post</th>
                {slots.map((s) => (
                  <th key={s.raw_slot} className={s.label}>
                    <div className="roster-slot-head">
                      <span>{timeRange(s.slot)}</span>
                      <span className="roster-pill">
                        <i className="dot" />
                        {s.label} · {temp(s.feels_like_c, unit)}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => {
                const exposed = p.exposure === 'exposed'
                return (
                  <tr key={p.post_id}>
                    <td className="roster-post">
                      <div className="inline">
                        {exposed ? <Snowflake size={17} /> : <Building2 size={17} />}
                        <strong>{p.name}</strong>
                      </div>
                      <span className="muted">
                        {exposed ? 'Exposed outdoor' : 'Sheltered indoor'}
                      </span>
                    </td>
                    {slots.map((s) => {
                      const shift = map.get(`${p.post_id}#${s.raw_slot}`)
                      const uncovered = !shift || shift.status !== 'assigned'
                      const isNew = shift && changed.has(shift.shift_id)
                      return (
                        <td
                          key={s.raw_slot}
                          className={
                            'roster-cell' +
                            (uncovered ? ' is-uncovered' : '') +
                            (isNew ? ' is-replaced' : '')
                          }
                        >
                          {uncovered ? (
                            <div className="roster-uncovered">
                              <AlertTriangle size={16} />
                              <span>Uncovered</span>
                            </div>
                          ) : (
                            <div className="roster-guard">
                              <div>
                                <strong>{shift.guard_name}</strong>
                                {isNew && <span className="replaced-tag">Replaced</span>}
                              </div>
                              <button
                                className="small-button"
                                onClick={() => onCall(shift.guard_id)}
                                disabled={busy}
                                title={`Report ${shift.guard_name} unavailable`}
                              >
                                <UserRoundMinus size={14} />
                                <span>Absent</span>
                              </button>
                            </div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="hint">
        Backed by AWS DynamoDB · Reporting a guard absent re-plans only their slots and sends an AWS SNS alert.
      </p>
    </section>
  )
}
