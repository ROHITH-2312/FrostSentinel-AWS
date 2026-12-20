import { useEffect, useRef, useState } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import { timeRange } from '../shift'

export default function ManualAssignModal({ shift, onAssign, onClose }) {
  const eligible = shift?.eligible_guards || []
  const [guardId, setGuardId] = useState(eligible[0]?.guard_id || '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const ref = useRef()

  useEffect(() => {
    const dialog = ref.current
    const parent = document.activeElement
    dialog.showModal()
    document.body.classList.add('locked')
    return () => {
      dialog.close()
      document.body.classList.remove('locked')
      parent?.focus({ preventScroll: true })
    }
  }, [])

  async function submit(e) {
    e.preventDefault()
    if (!guardId) return
    setSubmitting(true)
    setError('')
    try {
      await onAssign(shift.shift_id, guardId)
      onClose()
    } catch (err) {
      setError(err.message || 'Could not assign guard.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <dialog
      ref={ref}
      className="absence-modal solid-modal"
      aria-labelledby="manual-assign-title"
      onCancel={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose() }}
    >
      <div className="dialog-inside">
        <div className="modal-heading">
          <h2 id="manual-assign-title">Assign uncovered slot</h2>
          <button className="close" aria-label="Close picker" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <p className="muted">
          <strong>{shift.post_name}</strong> ({shift.exposure}) ·{' '}
          <span className="font-mono">{timeRange((shift.slot || '').replace('-', '–'))}</span> ·{' '}
          {shift.weather_label}
        </p>

        {eligible.length === 0 ? (
          <div className="warning">
            <TriangleAlert size={18} />
            No available guard passes the planner&apos;s cold/hour rules for this slot. Mark an absent guard available first, or call external relief.
          </div>
        ) : (
          <form onSubmit={submit}>
            <p className="muted">
              Only guards passing planner rules are listed. Assigned via DynamoDB lock with an SNS email.
            </p>
            <label>
              Eligible guard
              <select
                required
                value={guardId}
                onChange={(e) => setGuardId(e.target.value)}
                disabled={submitting}
              >
                <option value="" disabled>Choose an eligible guard</option>
                {eligible.map((g) => (
                  <option key={g.guard_id} value={g.guard_id}>
                    {g.name} · {g.exposed_hours_tonight ?? 0}h outdoors tonight
                  </option>
                ))}
              </select>
            </label>
            {error && <div className="warning"><TriangleAlert size={16} /> {error}</div>}
            <button className="primary modal-confirm-btn" type="submit" disabled={submitting || !guardId}>
              {submitting ? 'Assigning on AWS...' : 'Assign guard'}
            </button>
          </form>
        )}
      </div>
    </dialog>
  )
}
