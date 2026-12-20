import { useEffect, useState } from 'react'
import { AlertTriangle, Building2, CheckCircle2, Clock3, Signal, Snowflake, ThermometerSnowflake, UserRoundMinus, Wifi } from 'lucide-react'
import { timeRange } from '../shift'

const COPY = {
  en: {
    brand: 'FrostSentinel · Guard',
    viewing: 'Preview guard',
    onDuty: 'On duty tonight',
    offDuty: 'Absent tonight',
    window: 'Window',
    feelsLike: 'Feels like',
    indoorGuidance: 'Indoor post, no outdoor limit',
    exposedGuidance: (cap) => `Max ${cap}h outdoors, then move to a sheltered post`,
    weatherLabels: { Normal: 'Normal', Cold: 'Cold', Severe: 'Severe' },
    cantMakeIt: "I can't make it tonight",
    tapAgain: 'Tap again to confirm',
    cancel: 'Cancel',
    submitting: 'Reporting absence...',
    reportedOk: 'Reported. The roster is being re-planned.',
    notFound: 'Duty card not found',
    notFoundSub: 'Check the guard link from your supervisor or alert email.',
    absentReassigned: "You're marked absent tonight. Your shifts were reassigned.",
    noShifts: 'No shifts assigned tonight.',
    pilotNote: 'In a real society pilot, the supervisor forwards this link on WhatsApp. AWS SNS email is used for this demo.',
    absentSuffix: ' · Absent',
  },
  hi: {
    brand: 'FrostSentinel · गार्ड',
    viewing: 'गार्ड चुनें',
    onDuty: 'आज रात ड्यूटी पर',
    offDuty: 'आज रात अनुपस्थित',
    window: 'समय',
    feelsLike: 'महसूस तापमान',
    indoorGuidance: 'इनडोर पोस्ट, बाहरी समय सीमा नहीं',
    exposedGuidance: (cap) => `अधिकतम ${cap} घंटे बाहर, फिर इनडोर पोस्ट पर जाएँ`,
    weatherLabels: { Normal: 'सामान्य', Cold: 'ठंड', Severe: 'गंभीर ठंड' },
    cantMakeIt: 'मैं आज रात ड्यूटी पर नहीं आ पाऊँगा',
    tapAgain: 'पुष्टि करने के लिए फिर से टैप करें',
    cancel: 'रद्द करें',
    submitting: 'अनुपस्थिति दर्ज की जा रही है...',
    reportedOk: 'सूचना दर्ज हो गई। रोस्टर फिर से तैयार किया जा रहा है।',
    notFound: 'ड्यूटी कार्ड नहीं मिला',
    notFoundSub: 'सुपरवाइज़र या अलर्ट ईमेल से मिला लिंक दोबारा जांचें।',
    absentReassigned: 'आप आज रात अनुपस्थित दर्ज हैं। आपकी शिफ्ट दूसरे गार्ड को सौंप दी गई हैं।',
    noShifts: 'आज रात कोई शिफ्ट निर्धारित नहीं है।',
    pilotNote: 'असली पायलट में सुपरवाइज़र यह लिंक WhatsApp पर भेजते हैं। इस डेमो के लिए AWS SNS ईमेल उपयोग किया गया है।',
    absentSuffix: ' · अनुपस्थित',
  },
}

export default function GuardView({
  guards = [],
  shifts = [],
  slots = [],
  lockedGuardId = null,
  loading = false,
  language = 'en',
  onChangeLanguage,
  onReportAbsent,
}) {
  const [selectedId, setSelectedId] = useState(lockedGuardId || guards[0]?.id || 'G1')
  const [confirmStep, setConfirmStep] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [reported, setReported] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setConfirmStep(false)
    setReported(false)
    setError('')
    if (lockedGuardId) setSelectedId(lockedGuardId)
  }, [lockedGuardId])

  const activeId = lockedGuardId || selectedId
  const guard = lockedGuardId
    ? guards.find((g) => g.id.toLowerCase() === lockedGuardId.toLowerCase()) || null
    : guards.find((g) => g.id === activeId) || guards[0] || null

  const myShifts = guard
    ? shifts.filter((s) => s.guard_id === guard.id && s.status === 'assigned')
    : []
  const c = COPY[language === 'hi' ? 'hi' : 'en']
  const isNotFound = Boolean(lockedGuardId) && !loading && !guard

  async function handleAbsentClick() {
    if (!guard || submitting) return
    if (!confirmStep) {
      setConfirmStep(true)
      setError('')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await onReportAbsent(guard.id)
      setReported(true)
      setConfirmStep(false)
    } catch (err) {
      setError(err.message || 'Could not report absence. Please try again.')
      setConfirmStep(false)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="guard-stage" aria-label="Guard mobile view" lang={language}>
      <div className="guard-controls">
        {!lockedGuardId && (
          <label className="guard-switcher">
            <span>{c.viewing}</span>
            <select
              value={guard?.id || ''}
              onChange={(e) => {
                setSelectedId(e.target.value)
                setConfirmStep(false)
                setReported(false)
                setError('')
              }}
            >
              {guards.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.id}){!g.available ? c.absentSuffix : ''}
                </option>
              ))}
            </select>
          </label>
        )}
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

      {/* Scaled-up Mobile Phone Frame */}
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

          {isNotFound ? (
            <div className="guard-not-found" role="alert">
              <AlertTriangle size={26} />
              <h3>{c.notFound}</h3>
              <p className="muted">{c.notFoundSub}</p>
            </div>
          ) : (
            <>
              {guard && <h2 className="phone-guard-name">{guard.name}</h2>}

              {error && <p className="aws-toast is-error" role="alert">{error}</p>}

              {reported && (
                <div className="guard-confirm" role="status">
                  <div className="inline">
                    <CheckCircle2 size={17} />
                    <strong>{c.reportedOk}</strong>
                  </div>
                </div>
              )}

              {myShifts.length === 0 ? (
                <div className="empty" style={{ padding: '24px 0' }}>
                  <p>{guard && !guard.available ? c.absentReassigned : c.noShifts}</p>
                </div>
              ) : (
                <div className="guard-shift-list">
                  {myShifts.map((s) => {
                    const slotInfo = slots.find((sl) => sl.raw_slot === s.slot) || {}
                    const cap = slotInfo.max_outdoor_hours ?? 2
                    const exposed = s.exposure === 'exposed'
                    const weatherText = c.weatherLabels[s.weather_label] || s.weather_label
                    return (
                      <article key={s.shift_id} className={'guard-shift-item ' + s.weather_label}>
                        <div className="guard-shift-top">
                          <div className="inline">
                            {exposed ? <Snowflake size={17} /> : <Building2 size={17} />}
                            <h3>{s.post_name}</h3>
                          </div>
                          <span className="roster-pill">
                            <i className="dot" />
                            {weatherText}
                          </span>
                        </div>
                        <dl className="guard-shift-meta">
                          <div>
                            <dt><Clock3 size={13} /> {c.window}</dt>
                            <dd className="font-mono">{timeRange(s.slot.replace('-', '–'))}</dd>
                          </div>
                          <div>
                            <dt><ThermometerSnowflake size={13} /> {c.feelsLike}</dt>
                            <dd className="font-mono">{Number(s.feels_like_c).toFixed(1)}°C</dd>
                          </div>
                        </dl>
                        <p className="guard-guidance">
                          {exposed ? c.exposedGuidance(cap) : c.indoorGuidance}
                        </p>
                      </article>
                    )
                  })}
                </div>
              )}

              {guard?.available && myShifts.length > 0 && (
                <div className="guard-action-stack">
                  <button
                    type="button"
                    className={'primary guard-absent-btn' + (confirmStep ? ' is-confirming' : '')}
                    onClick={handleAbsentClick}
                    disabled={submitting}
                  >
                    <UserRoundMinus size={18} />
                    <span>
                      {submitting ? c.submitting : confirmStep ? c.tapAgain : c.cantMakeIt}
                    </span>
                  </button>
                  {confirmStep && !submitting && (
                    <button
                      type="button"
                      className="text-button guard-cancel-btn"
                      onClick={() => setConfirmStep(false)}
                    >
                      {c.cancel}
                    </button>
                  )}
                </div>
              )}

              <p className="phone-note">{c.pilotNote}</p>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
