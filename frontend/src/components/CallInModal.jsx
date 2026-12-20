import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Mail, TriangleAlert, X } from 'lucide-react'
import { timeRange, temp } from '../shift'

function Result({result, unit}) {
  const { absent, replacement, post, window:slot, warmup, slots_changed, slots_untouched, emails_sent } = result
  return <div className="replacement">
    {replacement ? <>
      <p className="result-line"><CheckCircle2 size={20}/> {slots_changed ?? 1} slot(s) re-planned. {slots_untouched ?? 14} untouched.</p>
      <dl>
        <div><dt>Covering for {absent}</dt><dd>{replacement}</dd></div>
        <div><dt>Post</dt><dd>{post}</dd></div>
        <div><dt>Window</dt><dd>{timeRange(slot.slot)}</dd></div>
        <div><dt>Feels like</dt><dd>{temp(slot.feels_like_c, unit)}</dd></div>
        <div><dt>Outdoor limit</dt><dd>{slot.max_outdoor_hours ?? 2} hours</dd></div>
        <div><dt>Warm-up break</dt><dd>{timeRange(warmup)}</dd></div>
      </dl>
      <details className="trace" open>
        <summary><Mail size={17}/>AWS SNS Email ({emails_sent ?? 1} sent)</summary>
        <p><strong>WinterShift: {replacement} → {post} · {timeRange(slot.slot)}</strong></p>
        <p>Hello {replacement}, please cover {absent} at {post} from {slot.slot.slice(0,5)} to {slot.slot.slice(-5)}. Feels like {temp(slot.feels_like_c, unit)}. Warm-up break at {timeRange(warmup)}.</p>
        <p className="muted">Dispatched live via AWS SNS &amp; logged in DynamoDB.</p>
      </details>
    </> : <div className="warning">
      <TriangleAlert/> {absent} is marked absent. No eligible rested guard was available — slot flagged Uncovered.
    </div>}
  </div>
}

export default function CallInModal({guards, selectedGuard, onReport, onClose, unit}) {
  const [guard, setGuard] = useState(selectedGuard || '')
  const [result, setResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const ref = useRef()
  const hasGuards = guards.some(g => g.available)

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
    setSubmitting(true)
    setError('')
    try {
      const next = await onReport(guard)
      setResult(next)
      if (ref.current) ref.current.scrollTop = 0
    } catch (err) {
      setError(err.message || 'Could not reach AWS call-in Lambda.')
    } finally {
      setSubmitting(false)
    }
  }

  return <dialog ref={ref} className="absence-modal solid-modal" aria-labelledby="report-title" onCancel={onClose}
    onClick={e => {if (e.target === ref.current) onClose()}}>
    <div className="dialog-inside">
      <div className="modal-heading">
        <h2 id="report-title">{result ? (result.replacement ? 'Cover assigned' : 'Cover needed') : 'Mark absent for tonight'}</h2>
        <button className="close" aria-label="Close report" onClick={onClose}><X size={20}/></button>
      </div>
      {result ? <>
        <div role="status"><Result result={result} unit={unit}/></div>
        <div className="modal-actions"><button className="primary" onClick={onClose}>Done</button></div>
      </> : !hasGuards ? <div className="empty"><p>All guards are marked absent. Click Reset demo on Tonight to restore the 10-guard roster.</p>
        <button className="primary" onClick={onClose}>Close</button></div> :
        <form onSubmit={submit}>
          <p className="muted">Marks the guard unavailable for all of their assigned slots tonight. Only their slots are re-planned with an atomic DynamoDB lock, and replacements receive an AWS SNS email.</p>
          <label>Unavailable guard
            <select required value={guard} onChange={e => setGuard(e.target.value)} disabled={submitting}>
              <option value="" disabled>Choose a guard</option>
              {guards.map(g => <option key={g.id} value={g.id} disabled={!g.available}>
                {g.name}{g.available ? ` · ${g.exposed_hours}h outdoors tonight` : ' · Already absent'}
              </option>)}
            </select>
          </label>
          {error && <div className="warning"><TriangleAlert size={16}/> {error}</div>}
          <button className="primary" type="submit" disabled={submitting || !guard}>
            {submitting ? 'Re-planning on AWS...' : 'Confirm absence for tonight'}
          </button>
        </form>}
    </div>
  </dialog>
}
