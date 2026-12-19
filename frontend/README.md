# FrostSentinel AI — Frontend Components

Pure, props-driven React + Tailwind CSS components for the FrostSentinel AI winter workforce safety dashboard.

## Local Setup (Windows PowerShell)

```powershell
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install tailwindcss @tailwindcss/vite lucide-react recharts
npm run dev
```

`src/main.jsx` is currently pointed at `src/DemoHarness.jsx` so you can test all 6 components offline with simulated `setTimeout` callbacks.

---

## Component Reference

### 1. `WeatherBar.jsx`
Displays the 4 overnight feels-like temperature slots (`22:00-00:00` through `04:00-06:00`), a `Simulate Cold Wave` switch, and per-slot severity override dropdowns.

- **Props & Defaults:**
  - `forecastSlots = []`: `Array<{ slot: string, feels_like_c: number, label: 'Normal' | 'Cold' | 'Severe', overridden?: boolean }>`
  - `coldWaveOn = false`: `boolean`
  - `onToggleColdWave = () => {}`: `(nextValue: boolean) => void`
  - `onOverrideSlot = () => {}`: `(slot: string, newLabel: string) => void`

```jsx
<WeatherBar
  forecastSlots={forecastSlots}
  coldWaveOn={coldWaveOn}
  onToggleColdWave={handleToggleColdWave}
  onOverrideSlot={handleOverrideSlot}
/>
```

### 2. `CallInModal.jsx`
Accessible modal (Esc, backdrop click, focus trap) for reporting a guard unavailable and previewing the minimal rule-based re-plan and SNS email.

- **Props & Defaults:**
  - `guards = []`: `Array<{ id: string, name: string, age?: number, risk_score?: number, exposed_hours?: number, severe_slots?: number, available?: boolean }>`
  - `selectedGuard = ''`: `string`
  - `onReportUnavailable = () => {}`: `(guardId: string) => Promise<void> | void`
  - `lastResult = null`: `{ guard_name, slots_updated, slots_untouched, replacement_guard, post, feels_like_c, outdoor_limit_hours, warmup_break_time, email_preview: { subject, body } } | null`
  - `isOpen = false`: `boolean`
  - `onClose = () => {}`: `() => void`

```jsx
<CallInModal
  guards={guards}
  selectedGuard={selectedGuardId}
  onReportUnavailable={handleReportUnavailable}
  lastResult={lastResult}
  isOpen={isModalOpen}
  onClose={() => setIsModalOpen(false)}
/>
```

### 3. `FairnessPanel.jsx`
Horizontal exposure bar chart sorted by `exposed_hours` descending, highlighting the highest-exposure guard and showing severe-cold slot counts.

- **Props & Defaults:**
  - `guards = []`: `Array<{ id, name, exposed_hours, severe_slots, available }>`

```jsx
<FairnessPanel guards={guards} />
```

### 4. `ConflictCard.jsx`
Demonstrates DynamoDB conditional write conflict handling with side-by-side Request A / Request B cards and a numbered execution trace.

- **Props & Defaults:**
  - `onRunConflictDemo = () => {}`: `() => void`
  - `conflictTrace = null`: `{ request_a: { status, guard, result }, request_b: { status, retry, result, guard }, steps: string[] } | null`
  - `loading = false`: `boolean`

```jsx
<ConflictCard
  onRunConflictDemo={handleRunConflictDemo}
  conflictTrace={conflictTrace}
  loading={conflictLoading}
/>
```

### 5. `RecommendationsPanel.jsx` (Bonus)
Displays Amazon Bedrock (Nova Lite) safety recommendations with an English / Hindi (`Noto Sans Devanagari`) toggle.

- **Props & Defaults:**
  - `recommendations = null`: `string[] | { en?: string[], hi?: string[], tips?: string[] } | null`
  - `language = 'en'`: `'en' | 'hi'`
  - `onChangeLanguage = () => {}`: `(lang: 'en' | 'hi') => void`
  - `loading = false`: `boolean`

```jsx
<RecommendationsPanel
  recommendations={recommendations}
  language={language}
  onChangeLanguage={setLanguage}
  loading={recLoading}
/>
```

### 6. `ComparisonCard.jsx` (Bonus)
Compares traditional static 8-hour shifts against 2-hour rule-based cold rotations.

- **Props & Defaults:**
  - `comparison = null`: `{ traditional: { exposed_hours, severe_slots }, optimized: { exposed_hours, severe_slots } } | null`

```jsx
<ComparisonCard comparison={comparison} />
```
