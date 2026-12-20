import { ArrowRight, Bell, Clock3, Cloud, Cpu, Database, Globe, Info, ShieldAlert } from 'lucide-react'
import ConflictCard from './ConflictCard'

const ARCH_STEPS = [
  { Icon: Globe, title: 'AWS Amplify', detail: 'Hosts this React + Vite app on HTTPS (auto-deploy from main).' },
  { Icon: Cloud, title: 'API Gateway', detail: 'HTTP API routing /roster, /forecast/refresh, /callin, and /demo/conflict.' },
  { Icon: Cpu, title: '3 Python Lambdas', detail: 'Forecast (Open-Meteo), Roster (greedy planner), and Call-In (minimal re-plan).' },
  { Icon: Database, title: 'DynamoDB (4 tables)', detail: 'Guards, Posts, Forecasts, Shifts + LOCK#guard#slot atomic transactions & LOG# feed.' },
  { Icon: Bell, title: 'EventBridge + SNS', detail: '6-hour scheduled forecast fetch + live replacement emails via SNS.' },
]

export default function HowItWorksPanel({ guards, conflict, onResult, onRunConflict, onRoster }) {
  return (
    <div className="ops-stack how-stack">
      {/* 1. AWS Architecture Flow */}
      <section className="solid-panel" aria-labelledby="arch-title">
        <div className="surface-header">
          <div>
            <h2 id="arch-title">How FrostSentinel runs on AWS</h2>
            <p>100% serverless stack deployed live in ap-southeast-2 — rule-based planning, zero fake ML.</p>
          </div>
          <span className="arch-region font-mono">ap-southeast-2</span>
        </div>

        <div className="arch-flow" role="list">
          {ARCH_STEPS.map((step, i) => {
            const StepIcon = step.Icon
            return (
              <div className="arch-node-wrap" key={step.title} role="listitem">
                <article className="arch-node">
                  <div className="arch-icon"><StepIcon size={18} /></div>
                  <h3>{step.title}</h3>
                  <p>{step.detail}</p>
                </article>
                {i < ARCH_STEPS.length - 1 && (
                  <ArrowRight className="arch-arrow" size={16} aria-hidden="true" />
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* 2. Live DynamoDB Double-Booking Conflict Test */}
      <ConflictCard
        guards={guards}
        result={conflict}
        onResult={onResult}
        onRunConflict={onRunConflict}
        onRoster={onRoster}
      />

      {/* 3. Assumptions & Honest Limits */}
      <section className="solid-panel" aria-labelledby="assumptions-title">
        <div className="panel-subhead">
          <div className="inline">
            <Info size={18} />
            <h3 id="assumptions-title">Planning assumptions &amp; known limits</h3>
          </div>
          <span className="muted">Transparent by design</span>
        </div>
        <div className="assumptions-grid">
          <article className="assumption-item">
            <div className="inline"><Clock3 size={16} /><strong>Configurable exposure thresholds</strong></div>
            <p>Normal (&gt;12°C → 4h cap), Cold (6–12°C → 2h cap), and Severe (&lt;6°C → 2h cap) are planning assumptions, not medical advice.</p>
          </article>
          <article className="assumption-item">
            <div className="inline"><Bell size={16} /><strong>Email is the hackathon demo channel</strong></div>
            <p>AWS SNS email avoids India SMS DLT registration. In a live housing society pilot, the supervisor would share guard links via WhatsApp.</p>
          </article>
          <article className="assumption-item">
            <div className="inline"><Cpu size={16} /><strong>Greedy planner without backtracking</strong></div>
            <p>Fills coldest outdoor slots first and caps continuous stretches. If all rested guards hit limits, the cell flags Uncovered rather than breaking caps.</p>
          </article>
          <article className="assumption-item">
            <div className="inline"><ShieldAlert size={16} /><strong>Prototype authentication</strong></div>
            <p>Open 1-click demo for hackathon judging. Amazon Cognito supervisor login and signed per-guard links are the next step for production.</p>
          </article>
        </div>
      </section>
    </div>
  )
}
