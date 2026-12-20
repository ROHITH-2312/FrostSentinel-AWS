import { useState } from 'react'
import { Building2, CheckCircle2, Clock3, Mail, Signal, Snowflake, ThermometerSnowflake, UserRoundMinus, Wifi } from 'lucide-react'
import { timeRange } from '../shift'

const COPY = {
  en: {
    brand: 'FrostSentinel · Guard',
    viewing: 'Preview guard',
    onDuty: 'On duty tonight',
    offDuty: 'Absent tonight',
    outdoorCap: 'Outdoor cap',
    warmup: 'Warm-up break',
    cantMakeIt: "I can't make it tonight",
    submitting: 'Finding cover on AWS...',
    noShifts: 'No shifts assigned tonight.',
    pilotNote: 'In a real society pilot, the supervisor forwards this link on WhatsApp. AWS SNS email is used for this demo.',
  },
  hi: {
    brand: 'FrostSentinel · गार्ड',
    viewing: 'गार्ड चुनें',
    onDuty: 'आज रात ड्यूटी पर',
    offDuty: 'आज रात अनुपस्थित',
    outdoorCap: 'बाहरी सीमा',
    warmup: 'वार्म-अप ब्रेक',
    cantMakeIt: 'मैं आज रात ड्यूटी पर नहीं आ पाऊँगा',
    submitting: 'सुपरवाइज़र को सूचित कर रहे हैं...',
    noShifts: 'आज रात कोई शिफ्ट नहीं है।',
    pilotNote: 'असली पायलट में सुपरवाइज़र यह लिंक WhatsApp पर भेजते हैं। इस डेमो के लिए AWS SNS ईमेल उपयोग किया गया है।',
  },
}

export default function GuardView({
  guards = [],
  shifts = [],
  slots = [],
  language = 'en',
  onChangeLanguage,
  onReportAbsent,
}) {
  const [selectedId, setSelectedId] = useState(guards[0]?.id || 'G1')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const guard = guards.find((g) => g.id === selectedId) || guards[0]
  const myShifts = guard ? shifts.filter((s) => s.guard_id === guard.id && s.status === 'assigned') : []
  const c = COPY[language === 'hi' ? 'hi' : 'en']

  async function handleAbsent() {
    if (!guard) return
    setSubmitting(true)
    setError('')
    try {
      const res = await onReportAbsent(guard.id)
      setResult(res)
    } catch (err) {
      setError(err.message || 'Could not submit absence.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="guard-stage" aria-label="Guard mobile view" lang={language}>
      <div className="guard-controls">
        <label className="guard-switcher">
          <span>{c.viewing}</span>
          <select
            value={guard?.id || ''}
            onChange={(e) => {
              setSelectedId(e.target.value)
              setResult(null)
              setError('')
            }}
          >
            {guards.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.id}){!g.available ? ' · Absent' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="segments languages" role="group" aria-label="Language">
          {['en', 'hi'].map((l) => (
            <button
              key={l}
              lang={l}
              aria-pressed={language === l}
              onClick={() => onChangeLanguage(l)}
            >
              {l === 'hi' ? 'हिन्दी' : 'English'}
            </button>
          ))}
        </div>
      </div>

      {/* Scaled-up Mobile Phone Frame (~10% larger for 1080p video readability) */}
      <div className="phone-frame">
        <div className="phone-notch" aria-hidden="true" />
        <div className="phone-statusbar font-mono" aria-hidden="true">
          <span>23:05</span>
          <span className="inline" style={{ gap: '6px' }}>
            <Signal size={13} />
            <Wifi size={13} />
            <span>84%</span>
          </span>
        </div>

        <div className="phone-screen">
          <div className="phone-appbar">
            <span className="inline"><Snowflake size={16} /><strong>{c.brand}</strong></span>
            {guard && (
              <span className={'guard-badge ' + (guard.available ? 'is-on' : 'is-off')}>
                {guard.available ? c.onDuty : c.offDuty}
              </span>
            )}
          </div>

          {guard && <h2 className="phone-guard-name">{guard.name}</h2>}

          {error && <p className="aws-toast is-error">{error}</p>}

          {result && (
            <div className="guard-confirm" role="status">
              <div className="inline">
                <CheckCircle2 size={17} />
                <strong>{result.slots_changed} slot(s) covered ({result.slots_untouched} untouched)</strong>
              </div>
              <p className="muted" style={{ marginTop: '5px', fontSize: '.86rem' }}>
                <Mail size={14} style={{ display: 'inline', marginRight: '5px' }} />
                {result.replacement
                  ? `${result.replacement} notified via AWS SNS (${result.emails_sent} sent).`
                  : 'Supervisor alerted via AWS SNS.'}
              </p>
            </div>
          )}

          {myShifts.length === 0 ? (
            <div className="empty" style={{ padding: '24px 0' }}>
              <p>{c.noShifts}</p>
            </div>
          ) : (
            <div className="guard-shift-list">
              {myShifts.map((s) => {
                const slotInfo = slots.find((sl) => sl.raw_slot === s.slot) || {}
                const end = s.slot.split('-')[1] || '04:00'
                const exposed = s.exposure === 'exposed'
                return (
                  <article key={s.shift_id} className={'guard-shift-item ' + s.weather_label}>
                    <div className="guard-shift-top">
                      <div className="inline">
                        {exposed ? <Snowflake size={17} /> : <Building2 size={17} />}
                        <h3>{s.post_name}</h3>
                      </div>
                      <span className="roster-pill">
                        <i className="dot" />
                        {s.weather_label}
                      </span>
                    </div>
                    <dl className="guard-shift-meta">
                      <div>
                        <dt><Clock3 size={13} /> Window</dt>
                        <dd className="font-mono">{timeRange(s.slot.replace('-', '–'))}</dd>
                      </div>
                      <div>
                        <dt><ThermometerSnowflake size={13} /> Feels like</dt>
                        <dd className="font-mono">{Number(s.feels_like_c).toFixed(1)}°C</dd>
                      </div>
                      <div>
                        <dt>{c.outdoorCap}</dt>
                        <dd>{exposed ? `${slotInfo.max_outdoor_hours ?? 2}h max` : 'Indoor'}</dd>
                      </div>
                      <div>
                        <dt>{c.warmup}</dt>
                        <dd>{exposed ? `${end} break` : 'Sheltered'}</dd>
                      </div>
                    </dl>
                  </article>
                )
              })}
            </div>
          )}

          {guard?.available && myShifts.length > 0 && (
            <button
              type="button"
              className="primary guard-absent-btn"
              onClick={handleAbsent}
              disabled={submitting}
            >
              <UserRoundMinus size={18} />
              <span>{submitting ? c.submitting : c.cantMakeIt}</span>
            </button>
          )}

          <p className="phone-note">{c.pilotNote}</p>
        </div>
      </div>
    </section>
  )
}
