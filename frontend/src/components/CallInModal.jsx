import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Mail, TriangleAlert, X } from 'lucide-react'
import { POSTS, timeRange, temp } from '../shift'

function Result({result, unit}) {
  const { absent, replacement, post, window:slot, warmup } = result
  return <div className="replacement">
    {replacement ? <>
      <p className="result-line"><CheckCircle2 size={20}/> One window updated. Three unchanged.</p>
      <dl>
        <div><dt>Covering for {absent}</dt><dd>{replacement}</dd></div>
        <div><dt>Outdoor post</dt><dd>{post}</dd></div>
        <div><dt>Window</dt><dd>{timeRange(slot.slot)}</dd></div>
        <div><dt>Feels like</dt><dd>{temp(slot.feels_like_c, unit)}</dd></div>
        <div><dt>Outdoor limit</dt><dd>2 hours</dd></div>
        <div><dt>Warm-up break</dt><dd>{timeRange(warmup)}</dd></div>
      </dl>
      <details className="trace">
        <summary><Mail size={17}/>Email preview</summary>
        <p><strong>Shift update · {post} · {timeRange(slot.slot)}</strong></p>
        <p>Hello {replacement}, please cover {absent} at {post} from {slot.slot.slice(0,5)} to {slot.slot.slice(-5)}. Your warm-up break is scheduled for {timeRange(warmup)}.</p>
        <p className="muted">Preview only. No email was sent.</p>
      </details>
    </> : <div className="warning">
      <TriangleAlert/> {absent} is off duty. No guard is available for {post} from {timeRange(slot.slot)}. This window needs cover.
    </div>}
  </div>
}

export default function CallInModal({guards, slots, selectedGuard, onReport, onClose, unit, onRoster}) {
  const [guard,setGuard] = useState(selectedGuard)
  const [post,setPost] = useState('')
  const [windowIndex,setWindowIndex] = useState(0)
  const [result,setResult] = useState(null)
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
  function submit(e) {
    e.preventDefault()
    const next = onReport(guard, post, windowIndex)
    setResult(next)
    ref.current.scrollTop = 0
  }
  return <dialog ref={ref} className="absence-modal" aria-labelledby="report-title" onCancel={onClose}
    onClick={e => {if (e.target === ref.current) onClose()}}>
    <div className="dialog-inside">
      <div className="modal-heading">
        <h2 id="report-title">{result ? (result.replacement ? 'Cover assigned' : 'Cover needed') : 'Report absence'}</h2>
        <button className="close" aria-label="Close report" onClick={onClose}><X size={20}/></button>
      </div>
      {result ? <>
        <div role="status"><Result result={result} unit={unit}/></div>
        <div className="modal-actions"><button className="ghost" onClick={onRoster}>View roster</button><button className="primary" onClick={onClose}>Done</button></div>
      </> : !hasGuards ? <div className="empty"><p>All guards are off duty. Reset the demo roster in Exposure to begin again.</p>
        <button className="ghost" onClick={onRoster}>View roster</button></div> :
        <form onSubmit={submit}>
          <p className="muted">Mark a guard off duty and find cover for one outdoor window.</p>
          <label>Unavailable guard
            <select required value={guard} onChange={e => setGuard(e.target.value)}>
              <option value="" disabled>Choose a guard</option>
              {guards.map(g => <option key={g.id} value={g.id} disabled={!g.available}>
                {g.name}{g.available ? ' · ' + g.exposed_hours + 'h outdoors · Risk ' + g.risk_score : ' · Off duty'}
              </option>)}
            </select>
          </label>
          <label>Post
            <select required value={post} onChange={e => setPost(e.target.value)}>
              <option value="" disabled>Choose a post</option>
              {POSTS.map(p => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>Time window
            <select value={windowIndex} onChange={e => setWindowIndex(Number(e.target.value))}>
              {slots.map((s,i) => <option value={i} key={s.slot}>{timeRange(s.slot)} · {temp(s.feels_like_c, unit)} · {s.label}</option>)}
            </select>
          </label>
          <p className="hint">This changes the demo roster only.</p>
          <button className="primary" type="submit">Confirm absence</button>
        </form>}
    </div>
  </dialog>
}
