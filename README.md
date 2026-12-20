# FrostSentinel (WinterShift)

A cold-aware night shift planner for security guards (housing societies and campuses, 8–20 guards), built on AWS serverless services for the AWS Winter Hack.

**Live App (AWS Amplify):** https://frostsentinel-aws.amplify.app  
**Live API Health Check (AWS API Gateway, `ap-southeast-2`):** https://111hig59j3.execute-api.ap-southeast-2.amazonaws.com/health

---

## The Problem & Hard Part

On severe winter nights (e.g., 3–5°C with fog in Delhi NCR), outdoor gate guards stand in the coldest hours (02:00–06:00) while rosters stay static, and 11 PM sick call-ins become chaotic phone trees with no checks on rest or cold exposure.

**The hard part:**
> A guard calls in absent on a severe-cold night. FrostSentinel re-plans **only** that guard's slots with a rested replacement within exposure caps, notifies them via AWS SNS, and uses a **DynamoDB `TransactWriteItems` lock** so two simultaneous assignment attempts can never double-book one guard onto two posts.

---

## AWS Architecture

```mermaid
flowchart LR
  User["Supervisor & Guard Browser"] --> Amplify["AWS Amplify (React + Vite)"]
  Amplify --> ApiGw["Amazon API Gateway (HTTP API)"]
  EB["Amazon EventBridge (rate 6h)"] --> ForecastFn["Lambda: ForecastFunction"]
  ForecastFn --> OpenMeteo["Open-Meteo API (apparent_temperature)"]
  ApiGw --> ForecastFn
  ApiGw --> RosterFn["Lambda: RosterFunction (Greedy Planner)"]
  ApiGw --> CallInFn["Lambda: CallInFunction (Re-plan + Lock)"]
  ForecastFn --> DDB["Amazon DynamoDB (Guards, Posts, Forecasts, Shifts + LOCK# & LOG#)"]
  RosterFn --> DDB
  CallInFn --> DDB
  CallInFn --> SNS["Amazon SNS (Email Alerts)"]
```

| AWS Service | Role in FrostSentinel |
|---|---|
| **AWS Amplify** | Hosts the React + Vite frontend over HTTPS with auto-deploy from `main`. |
| **Amazon API Gateway (HTTP API)** | Exposes `/health`, `/seed`, `/forecast/refresh`, `/roster/generate`, `/roster`, `/callin`, `/guard/available`, `/shift/assign`, `/demo/conflict`. |
| **AWS Lambda (Python 3.13)** | 4 functions via SAM (`template.yaml`): `HealthFunction`, `ForecastFunction`, `RosterFunction`, `CallInFunction`. |
| **Amazon DynamoDB (`PAY_PER_REQUEST`)** | 4 tables (`Guards`, `Posts`, `Forecasts`, `Shifts`). `Shifts` also stores `LOCK#<guard_id>#<slot_index>` items for atomic double-booking prevention and `LOG#<timestamp>` items for the live activity feed. |
| **Amazon EventBridge** | Runs `ForecastFunction` every 6 hours to fetch overnight feels-like temperatures from Open-Meteo. |
| **Amazon SNS** | Sends replacement/assignment emails (post, time, feels-like °C, outdoor cap, direct `#guard/{id}` card link) and uncovered-slot relief alerts. |

---

## How Double-Booking Prevention Works

In `backend/src/callin.py`, every assignment executes a DynamoDB **`TransactWriteItems`** transaction that atomically:
1. Updates the shift item (guarded by `ConditionExpression` on the previous guard), **and**
2. Writes a lock item `LOCK#<guard_id>#<slot_index>` with `ConditionExpression: "attribute_not_exists(shift_id)"`.

If two simultaneous attempts (tested via two threads behind a `threading.Barrier(2)` inside one Lambda invocation in `POST /demo/conflict`) try to assign the same guard to two posts in the same slot, DynamoDB lets one acquire the lock and rejects the second with `TransactionCanceledException (ConditionalCheckFailed)`, which safely retries with the next eligible rested guard. A side-by-side control run on an isolated `DEMO#` scratch key (deleted in `finally:`) demonstrates how plain writes without a lock produce a double-booking.

---

## Planning Assumptions & Known Limits (Honest Scope)

- **Rule-based planning, no ML:** Forecast comes from Open-Meteo (`apparent_temperature`); scheduling is a deterministic greedy algorithm (`backend/src/planner.py`, 9 unit tests).
- **Configurable thresholds, not medical advice:** `Normal (>12°C → 4h outdoor cap)`, `Cold (6–12°C → 2h cap)`, and `Severe (<6°C → 2h cap)` are configurable planning assumptions.
- **Notification channel:** AWS SNS email is used for the hackathon demo (India SMS requires DLT registration; WhatsApp Business requires approval). In a real housing society pilot, supervisors would forward guard links via WhatsApp.
- **Authentication:** Open prototype for hackathon judging (including direct guard duty card links like `#guard/G1` without login); Amazon Cognito supervisor auth and signed per-guard tokens are the next step for production.
- **Greedy planner without backtracking:** If all rested guards hit exposure caps, a slot is explicitly flagged `Uncovered` rather than silently breaking exposure limits.

---

## Running & Deploying

```bash
# Backend unit tests (pure Python, no AWS needed)
cd backend/tests
python -m unittest test_planner -v

# Deploy backend (AWS SAM)
cd ../
sam build
sam deploy

# Run frontend locally (connects to live AWS API)
cd ../frontend
npm install
npm run dev
```
