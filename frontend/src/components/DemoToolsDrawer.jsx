import { useEffect } from 'react'
import { RotateCcw, Wrench, X } from 'lucide-react'
import ConflictCard from './ConflictCard'

export default function DemoToolsDrawer({
  isOpen,
  onClose,
  guards,
  conflict,
  onResult,
  onRunConflict,
  onReset,
  busy,
}) {
  useEffect(() => {
    if (!isOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-tools-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <aside className="demo-drawer">
        <div className="drawer-header">
          <div className="inline">
            <Wrench size={18} />
            <div>
              <h2 id="demo-tools-title">Demo tools</h2>
              <p className="muted">Rule-based planning, no ML · Live AWS ap-southeast-2</p>
            </div>
          </div>
          <button className="close" aria-label="Close demo tools" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          <ConflictCard
            guards={guards}
            result={conflict}
            onResult={onResult}
            onRunConflict={onRunConflict}
          />

          <section className="drawer-reset-box">
            <div>
              <h3>Reset demo state</h3>
              <p className="muted">
                Re-seeds 10 available guards, 4 posts, Severe cold wave, and 16/16 covered shifts in DynamoDB.
              </p>
            </div>
            <button
              className="ghost"
              disabled={busy}
              onClick={async () => {
                await onReset()
                onClose()
              }}
            >
              <RotateCcw size={15} />
              <span>{busy ? 'Resetting...' : 'Reset demo'}</span>
            </button>
          </section>
        </div>
      </aside>
    </div>
  )
}
