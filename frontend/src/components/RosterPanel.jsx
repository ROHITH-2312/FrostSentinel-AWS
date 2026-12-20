import { Activity, AlertTriangle, Building2, RefreshCw, RotateCcw, Shield, Snowflake } from 'lucide-react'
import { temp, timeRange } from '../shift'

const KIND_LABEL = {
  seed: 'SEED',
  forecast: 'WEATHER',
  roster: 'ROSTER',
  callin: 'CALL-IN + SNS',
  conflict: 'DDB LOCK',
}

export default function RosterPanel({
  posts = [],
  slots = [],
  shifts = [],
  guards = [],
  events = [],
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
  const uncoveredCount = Math.max(0, (coverage.total || 0) - (coverage.covered || 0))
  const sortedGuards = [...guards].sort(
    (a, b) => b.exposed_hours - a.exposed_hours || b.severe_slots - a.severe_slots
  )
  const maxExposed = Math.max(4, ...sortedGuards.map((g) => g.exposed_hours || 0))

  return (
    <div className="ops-stack">
      {/* 1. Tonight's Night Roster */}
      <section className="solid-panel" aria-labelledby="roster-title">
        <div className="surface-header">
          <div>
            <div className="inline" style={{ flexWrap: 'wrap' }}>
              <h2 id="roster-title">Tonight&apos;s night roster</h2>
              {uncoveredCount > 0 && (
                <span className="attention-pill">
                  <AlertTriangle size={13} />
                  {uncoveredCount} needs attention
                </span>
              )}
            </div>
            <p>
              {coverage.covered} of {coverage.total} slots covered · Click any guard to mark absent for tonight.
            </p>
          </div>
          <div className="roster-actions">
            <button className="ghost" onClick={onGenerate} disabled={busy}>
              <RefreshCw size={15} />
              <span>Re-plan</span>
            </button>
            <button className="ghost" onClick={onReset} disabled={busy}>
              <RotateCcw size={15} />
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
                        <span className="font-mono">{timeRange(s.slot)}</span>
                        <span className="roster-pill">
                          <i className="dot" />
                          {s.label} · {temp(s.feels_like_c, unit)} · {s.max_outdoor_hours}h cap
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
                          {exposed ? <Snowflake size={16} /> : <Building2 size={16} />}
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
                        const severeOutdoor = exposed && s.label === 'Severe'
                        return (
                          <td
                            key={s.raw_slot}
                            className={
                              'roster-cell' +
                              (uncovered ? ' is-uncovered' : '') +
                              (isNew ? ' is-replaced' : '') +
                              (severeOutdoor ? ' is-severe' : '')
                            }
                          >
                            {uncovered ? (
                              <div className="roster-uncovered">
                                <AlertTriangle size={15} />
                                <span>Uncovered</span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="cell-pick"
                                onClick={() => onCall(shift.guard_id)}
                                disabled={busy}
                                title={`Click to mark ${shift.guard_name} absent for tonight`}
                              >
                                <span className="cell-name">{shift.guard_name}</span>
                                {isNew ? (
                                  <span className="replaced-tag">Replaced</span>
                                ) : (
                                  <span className="cell-hover-hint">Mark absent</span>
                                )}
                              </button>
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
      </section>

      {/* 2. Side-by-side: Guard Exposure Balance + Live DynamoDB Activity Feed */}
      <div className="ops-two-col">
        <section className="solid-panel" aria-labelledby="exposure-inline-title">
          <div className="panel-subhead">
            <div className="inline">
              <Shield size={18} />
              <h3 id="exposure-inline-title">Outdoor exposure balance</h3>
            </div>
            <span className="muted font-mono">Max 4h / night</span>
          </div>
          <ul className="compact-exposure">
            {sortedGuards.map((g) => (
              <li key={g.id} className={!g.available ? 'is-away' : ''}>
                <div className="exp-row-top">
                  <strong>{g.name}</strong>
                  <span className="exp-nums font-mono">
                    {!g.available ? (
                      <em className="away-pill">Absent</em>
                    ) : (
                      <>
                        <span>{g.exposed_hours}h outdoor</span>
                        {g.severe_slots > 0 && (
                          <span className="severe-tag">{g.severe_slots} severe</span>
                        )}
                      </>
                    )}
                  </span>
                </div>
                <div className="exp-bar-bg">
                  <div
                    className={'exp-bar-fill' + (g.severe_slots > 0 ? ' is-severe' : '')}
                    style={{ width: `${Math.min(100, (g.exposed_hours / maxExposed) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="solid-panel" aria-labelledby="activity-feed-title">
          <div className="panel-subhead">
            <div className="inline">
              <Activity size={18} />
              <h3 id="activity-feed-title">Live AWS activity feed</h3>
            </div>
            <span className="muted font-mono">DynamoDB log</span>
          </div>
          {events.length === 0 ? (
            <p className="muted" style={{ paddingTop: '18px' }}>
              Actions (Open-Meteo fetch, cold wave simulation, roster plan, call-ins, DynamoDB locks) will appear here live.
            </p>
          ) : (
            <ol className="activity-feed">
              {events.map((ev) => (
                <li key={ev.id}>
                  <div className="feed-meta">
                    <span className={'feed-kind kind-' + ev.kind}>
                      {KIND_LABEL[ev.kind] || 'AWS'}
                    </span>
                    <time className="font-mono">{ev.time}</time>
                  </div>
                  <p>{ev.summary}</p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  )
}
