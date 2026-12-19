import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  GitBranch,
  Shield,
  Snowflake,
  Sparkles,
  ThermometerSnowflake,
  UserX,
} from 'lucide-react';
import WeatherBar from './components/WeatherBar.jsx';
import CallInModal from './components/CallInModal.jsx';
import FairnessPanel from './components/FairnessPanel.jsx';
import ConflictCard from './components/ConflictCard.jsx';
import RecommendationsPanel from './components/RecommendationsPanel.jsx';
import ComparisonCard from './components/ComparisonCard.jsx';

const BASE_FORECAST = [
  { slot: '22:00-00:00', feels_like_c: 13.2, label: 'Normal', overridden: false },
  { slot: '00:00-02:00', feels_like_c: 9.4, label: 'Cold', overridden: false },
  { slot: '02:00-04:00', feels_like_c: 4.8, label: 'Severe', overridden: false },
  { slot: '04:00-06:00', feels_like_c: 7.1, label: 'Cold', overridden: false },
];

const INITIAL_GUARDS = [
  { id: 'g-1', name: 'Aarav Sharma', age: 29, risk_score: 24, exposed_hours: 4, severe_slots: 1, available: true },
  { id: 'g-2', name: 'Vikram Singh', age: 42, risk_score: 48, exposed_hours: 2, severe_slots: 0, available: true },
  { id: 'g-3', name: 'Priya Nair', age: 34, risk_score: 31, exposed_hours: 4, severe_slots: 1, available: true },
  { id: 'g-4', name: 'Rohan Verma', age: 51, risk_score: 62, exposed_hours: 2, severe_slots: 0, available: true },
];

const MOCK_RECOMMENDATIONS = {
  en: [
    'Rotate outdoor gate guards every 2 hours during Cold and Severe slots.',
    'Ensure insulated gloves, windproof outer layers, and warm hydration are stocked at the guardhouse.',
    'Schedule a 20-minute indoor warm-up break immediately after any <6°C slot.',
  ],
  hi: [
    'ठंड और गंभीर शीत स्लॉट के दौरान हर 2 घंटे में बाहरी गेट गार्ड की ड्यूटी बदलें।',
    'गार्डहाउस में इंसुलेटेड दस्ताने, विंडप्रूफ जैकेट और गर्म पेय पदार्थ उपलब्ध रखें।',
    '6°C से कम तापमान वाले स्लॉट के तुरंत बाद 20 मिनट का इनडोर वार्म-अप ब्रेक दें।',
  ],
};

const MOCK_COMPARISON = {
  traditional: { exposed_hours: 8, severe_slots: 2 },
  optimized: { exposed_hours: 4, severe_slots: 1 },
};

const NAV_ITEMS = [
  { id: 'weather', label: 'Weather Forecast', Icon: ThermometerSnowflake },
  { id: 'fairness', label: 'Exposure Fairness', Icon: Shield },
  { id: 'comparison', label: 'Schedule Comparison', Icon: BarChart3 },
  { id: 'conflict', label: 'Conflict Safety', Icon: GitBranch },
  { id: 'recommendations', label: 'AI Safety Tips', Icon: Sparkles },
];

function HeaderSnowfall({ pointerRef, intense = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let animationFrameId;
    let width = 0;
    let height = 0;

    const flakeCount = intense ? 75 : 42;
    const speedMultiplier = intense ? 1.6 : 1;

    const flakes = Array.from({ length: flakeCount }, () => ({
      x: Math.random() * 1400,
      y: Math.random() * 140,
      radius: 1 + Math.random() * 2.2,
      speedY: (0.35 + Math.random() * 0.75) * speedMultiplier,
      speedX: (Math.random() - 0.5) * 0.35,
      opacity: 0.25 + Math.random() * 0.55,
      vxBoost: 0,
      vyBoost: 0,
    }));

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = window.devicePixelRatio || 1;
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      const pointer = pointerRef.current;

      for (const f of flakes) {
        if (!reducedMotion) {
          if (pointer && pointer.active) {
            const dx = f.x - pointer.x;
            const dy = f.y - pointer.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 90 && dist > 0.1) {
              const force = ((90 - dist) / 90) * 0.65;
              f.vxBoost += (dx / dist) * force;
              f.vyBoost += (dy / dist) * force * 0.5;
            }
          }

          f.vxBoost *= 0.94;
          f.vyBoost *= 0.94;
          f.x += f.speedX + f.vxBoost;
          f.y += f.speedY + f.vyBoost;

          if (f.y > height + 4) {
            f.y = -4;
            f.x = Math.random() * (width || 1200);
            f.vxBoost = 0;
            f.vyBoost = 0;
          }
          if (f.x > width + 4) f.x = -4;
          if (f.x < -4) f.x = width + 4;
        }

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(186, 230, 253, ${f.opacity})`;
        ctx.fill();
      }

      if (!reducedMotion) {
        animationFrameId = window.requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      window.removeEventListener('resize', resize);
      if (animationFrameId) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, [intense, pointerRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}

export default function DemoHarness() {
  const [activeSection, setActiveSection] = useState('weather');
  const [coldWaveOn, setColdWaveOn] = useState(false);
  const [forecastSlots, setForecastSlots] = useState(BASE_FORECAST);
  const [guards, setGuards] = useState(INITIAL_GUARDS);

  const [modalOpen, setModalOpen] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const [conflictLoading, setConflictLoading] = useState(false);
  const [conflictTrace, setConflictTrace] = useState(null);

  const [language, setLanguage] = useState('en');
  const [recLoading, setRecLoading] = useState(false);
  const [callInCount, setCallInCount] = useState(0);
  const headerPointerRef = useRef({ x: 0, y: 0, active: false });

  const handleToggleColdWave = (nextValue) => {
    setColdWaveOn(nextValue);
    setForecastSlots((prev) =>
      prev.map((slot, index) => {
        if (nextValue) {
          const temp = Number((slot.feels_like_c - 6).toFixed(1));
          const label = temp < 6 ? 'Severe' : temp <= 12 ? 'Cold' : 'Normal';
          return { ...slot, feels_like_c: temp, label, overridden: false };
        }
        return { ...BASE_FORECAST[index] };
      })
    );
  };

  const handleOverrideSlot = (slotName, newLabel) => {
    setForecastSlots((prev) =>
      prev.map((item, index) => {
        if (item.slot !== slotName) return item;
        if (newLabel === 'Default') {
          const base = BASE_FORECAST[index] || item;
          if (coldWaveOn) {
            const temp = Number((base.feels_like_c - 6).toFixed(1));
            const label = temp < 6 ? 'Severe' : temp <= 12 ? 'Cold' : 'Normal';
            return { ...base, feels_like_c: temp, label, overridden: false };
          }
          return { ...base, overridden: false };
        }
        return { ...item, label: newLabel, overridden: true };
      })
    );
  };

  const handleReportUnavailable = (guardId, gate) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        const sickGuard = guards.find((g) => g.id === guardId);
        const replacement =
          guards.find((g) => g.id !== guardId && g.available) || guards[0];
        const selectedGate = gate || 'North Gate (Outdoor)';
        const activeSlot = forecastSlots[callInCount % forecastSlots.length];
        setCallInCount((prev) => prev + 1);

        setGuards((prev) =>
          prev.map((g) => {
            if (g.id === guardId) return { ...g, available: false };
            if (replacement && g.id === replacement.id) {
              return { ...g, exposed_hours: g.exposed_hours + 2 };
            }
            return g;
          })
        );

        setLastResult({
          guard_name: sickGuard?.name || 'Selected Guard',
          slots_updated: 1,
          slots_untouched: 3,
          replacement_guard: replacement?.name || 'Vikram Singh',
          post: selectedGate,
          feels_like_c: activeSlot?.feels_like_c ?? 4.8,
          outdoor_limit_hours: 2,
          warmup_break_time: '04:00-04:20',
          email_preview: {
            subject: `[FrostSentinel AI] Shift Update: ${replacement?.name || 'Guard'} assigned to ${selectedGate}`,
            body: `Hello ${replacement?.name || 'Guard'},\n\nYou have been assigned to ${selectedGate} for ${activeSlot?.slot || '02:00-04:00'} (2h outdoor limit) due to a last-minute call-in.\nWarm-up break is scheduled at 04:00-04:20.`,
          },
        });
        resolve();
      }, 650);
    });
  };

  const handleRunConflictDemo = (guardAId, guardBId) => {
    setConflictLoading(true);
    setTimeout(() => {
      const firstGuard =
        guards.find((g) => g.id === guardAId) ||
        guards.find((g) => g.available !== false) ||
        guards[0];
      const requestedSecond = guards.find((g) => g.id === guardBId);
      const secondGuard =
        (requestedSecond && requestedSecond.id !== firstGuard?.id
          ? requestedSecond
          : null) ||
        guards.find((g) => g.id !== firstGuard?.id && g.available !== false) ||
        guards.find((g) => g.id !== firstGuard?.id) ||
        guards[1];

      const nameA = firstGuard?.name || 'Aarav Sharma';
      const nameB = secondGuard?.name || 'Priya Nair';

      setConflictTrace({
        request_a: {
          status: 'Lock Acquired',
          guard: nameA,
          result: 'Assigned',
        },
        request_b: {
          status: 'ConditionalCheckFailed',
          retry: 'Auto-Retried',
          result: 'Next Guard Assigned',
          guard: nameB,
        },
        steps: [
          `Supervisor A (${nameA}) and Supervisor B (${requestedSecond?.name || nameB}) both request slot 02:00-04:00 at North Gate.`,
          `Request A writes DynamoDB item with attribute_not_exists(assigned_guard) and assigns ${nameA}.`,
          'Request B fails with ConditionalCheckFailedException (no double-booking).',
          `Request B auto-retries against the next lowest-exposure available guard (${nameB}) and succeeds.`,
        ],
      });
      setConflictLoading(false);
    }, 800);
  };

  const handleChangeLanguage = (nextLang) => {
    setRecLoading(true);
    setLanguage(nextLang);
    setTimeout(() => {
      setRecLoading(false);
    }, 350);
  };

  const tradHours = forecastSlots.length * 2;
  const tradSevere = forecastSlots.filter((s) => s.label === 'Severe').length;
  const availableGuardCount = Math.max(
    1,
    guards.filter((g) => g.available !== false).length
  );
  const optHours = guards.reduce(
    (max, g) => Math.max(max, Number(g.exposed_hours) || 0),
    0
  );
  const optSevere =
    tradSevere === 0
      ? 0
      : Math.max(1, Math.ceil(tradSevere / Math.min(availableGuardCount, 2)));

  const dynamicComparison = {
    traditional: { exposed_hours: tradHours, severe_slots: tradSevere },
    optimized: { exposed_hours: optHours, severe_slots: optSevere },
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          headerPointerRef.current = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            active: true,
          };
        }}
        onMouseLeave={() => {
          headerPointerRef.current.active = false;
        }}
        className="relative overflow-hidden border-b border-slate-800 bg-slate-900/70 backdrop-blur"
      >
        <HeaderSnowfall pointerRef={headerPointerRef} intense={coldWaveOn} />
        <div className="relative z-10 flex w-full flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <div className="rounded-2xl border border-sky-400/40 bg-sky-500/15 p-3 text-sky-300">
              <Snowflake className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-['Space_Grotesk',sans-serif] text-2xl font-medium tracking-tight text-white sm:text-3xl">
                FrostSentinel AI - Component Demo Harness
              </h1>
              <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">
                Interactive component preview with simulated data
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition-colors hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            <UserX className="h-4 w-4" aria-hidden="true" />
            <span>Open Call-In Modal</span>
          </button>
        </div>
      </header>

      <div className="flex w-full flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:items-start lg:px-8">
        <aside className="w-full shrink-0 space-y-4 lg:sticky lg:top-6 lg:w-72">
          <nav
            aria-label="Dashboard sections"
            className="rounded-2xl border border-slate-800 bg-slate-900/80 p-3 shadow-lg shadow-slate-950/50"
          >
            <p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Sections
            </p>
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const NavIcon = item.Icon;
                const isActive = activeSection === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setActiveSection(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        isActive
                          ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                          : 'border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      }`}
                    >
                      <NavIcon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-sky-300' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg shadow-slate-950/50">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Shift Overview
            </p>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Available Guards</dt>
                <dd className="font-mono font-semibold text-emerald-300">
                  {guards.filter((g) => g.available !== false).length} / {guards.length}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Advisory</dt>
                <dd
                  className={`font-semibold ${
                    coldWaveOn ? 'text-rose-300' : 'text-blue-300'
                  }`}
                >
                  {coldWaveOn ? 'Extreme Cold' : 'Normal Cold'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Night Window</dt>
                <dd className="font-mono text-slate-200">22:00 - 06:00</dd>
              </div>
            </dl>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          {activeSection === 'weather' && (
            <WeatherBar
              forecastSlots={forecastSlots}
              coldWaveOn={coldWaveOn}
              onToggleColdWave={handleToggleColdWave}
              onOverrideSlot={handleOverrideSlot}
            />
          )}

          {activeSection === 'fairness' && <FairnessPanel guards={guards} />}

          {activeSection === 'comparison' && (
            <ComparisonCard comparison={dynamicComparison} />
          )}

          {activeSection === 'conflict' && (
            <ConflictCard
              onRunConflictDemo={handleRunConflictDemo}
              conflictTrace={conflictTrace}
              loading={conflictLoading}
              guards={guards}
            />
          )}

          {activeSection === 'recommendations' && (
            <RecommendationsPanel
              recommendations={MOCK_RECOMMENDATIONS}
              language={language}
              onChangeLanguage={handleChangeLanguage}
              loading={recLoading}
            />
          )}
        </main>
      </div>

      <CallInModal
        guards={guards}
        selectedGuard=""
        onReportUnavailable={handleReportUnavailable}
        lastResult={lastResult}
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
