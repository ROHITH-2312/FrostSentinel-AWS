import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Mail, TriangleAlert, X } from 'lucide-react'
import { timeRange, temp } from '../shift'

function Result({result, unit}) {
  if (result.mode === 'available') {
    const { guard_name, slots_filled, slots_untouched, uncovered_remaining, changes = [], emails_sent } = result
    return <div className="replacement">
      <p className="result-line">
        <CheckCircle2 size={20}/> {guard_name} marked available. {slots_filled} uncovered slot(s) filled, {slots_untouched} untouched.
      </p>
      {changes.length > 0 ? (
        <dl>
          {changes.map(c => (
            <div key={c.shift_id}>
              <dt>{c.post_name} · {timeRange(c.slot.replace('-', '–'))}</dt>
              <dd>{c.new_guard}</dd>
            </div>
          ))}
          <div><dt>AWS SNS Emails</dt><dd>{emails_sent} sent</dd></div>
        </dl>
      ) : (
        <p className="muted" style={{ paddingTop: '8px' }}>
          {uncovered_remaining > 0
            ? `${uncovered_remaining} slot(s) still uncovered (no eligible assignment under current cold/hour caps).`
            : 'No uncovered slots needed filling. Guard is ready for future shifts.'}
        </p>
      )}
    </div>
  }

  const { absent, replacement, post, exposure, window:slot, slots_changed, slots_untouched, emails_sent, uncovered_alert_sent } = result
  const cap = slot?.max_outdoor_hours ?? 2
  const guidance = exposure === 'exposed'
    ? `Max ${cap}h outdoors, then move to a sheltered post.`
    : 'This is an indoor post, so no outdoor limit applies.'
  return <div className="replacement">
    {replacement ? <>
      <p className="result-line"><CheckCircle2 size={20}/> {slots_changed ?? 1} slot(s) re-planned. {slots_untouched ?? 14} untouched.</p>
      <dl>
        <div><dt>Covering for {absent}</dt><dd>{replacement}</dd></div>
        <div><dt>Post</dt><dd>{post} ({exposure})</dd></div>
        <div><dt>Window</dt><dd>{timeRange(slot.slot)}</dd></div>
        <div><dt>Feels like</dt><dd>{temp(slot.feels_like_c, unit)}</dd></div>
        <div><dt>Guidance</dt><dd>{guidance}</dd></div>
      </dl>
      <details className="trace" open>
        <summary><Mail size={17}/>AWS SNS Email ({emails_sent ?? 1} sent)</summary>
        <p><strong>FrostSentinel: {replacement} → {post} · {timeRange(slot.slot)}</strong></p>
        <p>Hello {replacement}, New assignment (covering for {absent}): {post} ({exposure}), {slot.slot.slice(0,5)} to {slot.slot.slice(-5)}, feels like {temp(slot.feels_like_c, unit)}. {guidance}</p>
        <p className="muted">Dispatched live via AWS SNS &amp; logged in DynamoDB.</p>
      </details>
    </> : <div className="warning">
      <TriangleAlert/> {absent} is marked absent. No eligible rested guard was available — slot flagged Uncovered.{uncovered_alert_sent ? ' Uncovered alert email sent via AWS SNS.' : ''}
    </div>}
  </div>
}

export default function CallInModal({guards, selectedGuard, onReport, onMarkAvailable, onClose, unit}) {
  const [guard, setGuard] = useState(selectedGuard || '')
  const [confirmingAvailable, setConfirmingAvailable] = useState(false)
  const [result, setResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const ref = useRef()
  const selectedObj = guards.find(g => g.id === guard)
  const isReturning = Boolean(selectedObj && !selectedObj.available)

  useEffect(() => {
    const dialog = ref.current
    const parent = document.activeElement
    dialog.showModal()
    document.body.classList.add('locked')
    return () => {
      dialog.close()
      document.body.classList.remove('locked')
      parent?.focus({ preventScroll:true })
    }
  }, [])

  async function submit(e) {
    e.preventDefault()
    if (!guard) return
    if (isReturning && !confirmingAvailable) {
      setConfirmingAvailable(true)
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const next = isReturning ? await onMarkAvailable(guard) : await onReport(guard)
      setConfirmingAvailable(false)
      setResult(next)
      if (ref.current) ref.current.scrollTop = 0
    } catch (err) {
      setConfirmingAvailable(false)
      setError(err.message || 'Could not reach AWS Lambda.')
    } finally {
      setSubmitting(false)
    }
  }

  const modalTitle = result
    ? (result.mode === 'available'
      ? 'Guard marked available'
      : (result.replacement ? 'Cover assigned' : 'Cover needed'))
    : (isReturning ? 'Mark available for tonight' : 'Mark absent for tonight')

  return <dialog ref={ref} className="absence-modal solid-modal" aria-labelledby="report-title" onCancel={onClose}
    onClick={e => {if (e.target === ref.current) onClose()}}>
    <div className="dialog-inside">
      <div className="modal-heading">
        <h2 id="report-title">{modalTitle}</h2>
        <button className="close" aria-label="Close report" onClick={onClose}><X size={20}/></button>
      </div>
      {result ? <>
        <div role="status"><Result result={result} unit={unit}/></div>
        <div className="modal-actions"><button className="primary" onClick={onClose}>Done</button></div>
      </> :
        <form onSubmit={submit}>
          <p className="muted">
            {isReturning
              ? 'Sets status back to available and fills only uncovered slots. Existing assignments stay untouched.'
              : 'Their slots are re-planned and replacements get an email.'}
          </p>
          <label>{isReturning ? 'Guard to restore' : 'Guard'}
            <select required value={guard} onChange={e => { setGuard(e.target.value); setConfirmingAvailable(false); setError('') }} disabled={submitting}>
              <option value="" disabled>Choose a guard</option>
              {guards.map(g => <option key={g.id} value={g.id}>
                {g.name}{g.available ? ` · ${g.exposed_hours}h outdoors tonight` : ' · Mark available'}
              </option>)}
            </select>
          </label>
          {error && <div className="warning"><TriangleAlert size={16}/> {error}</div>}
          <button
            className={'primary modal-confirm-btn' + (isReturning && confirmingAvailable ? ' is-confirming-avail' : '')}
            type="submit"
            disabled={submitting || !guard}
          >
            {submitting
              ? (isReturning ? 'Updating availability on AWS...' : 'Re-planning on AWS...')
              : (isReturning
                ? (confirmingAvailable ? 'Tap again to confirm' : 'Mark available')
                : 'Confirm absence for tonight')}
          </button>
          {isReturning && confirmingAvailable && !submitting && (
            <button type="button" className="guard-cancel-btn" onClick={() => setConfirmingAvailable(false)}>
              Cancel
            </button>
          )}
        </form>}
    </div>
  </dialog>
}
