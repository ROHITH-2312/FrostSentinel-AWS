"""Roster Lambda: POST /seed, POST /roster/generate, GET /roster."""
import json
import os
import threading
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

import planner
from forecast import build_forecast

IST = timezone(timedelta(hours=5, minutes=30))
_local = threading.local()   # boto3 resources are not thread-safe, so each thread gets its own
sns = boto3.client("sns")


def table(env_name):
    if not hasattr(_local, "ddb"):
        _local.ddb = boto3.session.Session().resource("dynamodb")
    return _local.ddb.Table(os.environ[env_name])


def today():
    return datetime.now(IST).strftime("%Y-%m-%d")


def _num(x):
    if isinstance(x, Decimal):
        return int(x) if x == x.to_integral_value() else float(x)
    return str(x)


def resp(code, body):
    return {
        "statusCode": code,
        "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
        "body": json.dumps(body, default=_num),
    }


def scan_all(t):
    items = t.scan()["Items"]
    return items


def load_shifts(roster_date):
    """Real shifts only (lock and log items are hidden). Consistent read so we never see stale data."""
    items = table("SHIFTS_TABLE").query(
        KeyConditionExpression=Key("roster_date").eq(roster_date), ConsistentRead=True)["Items"]
    shifts = [s for s in items if not s["shift_id"].startswith(("LOCK#", "LOG#"))]
    shifts.sort(key=lambda s: (int(s["slot_index"]), s["post_id"]))
    return shifts


def log_event(roster_date, kind, summary):
    """Persist a real audit event into ShiftsTable (LOG#<timestamp>) so the UI feed is 100% real."""
    now = datetime.now(IST)
    ts = now.isoformat(timespec="milliseconds")
    table("SHIFTS_TABLE").put_item(Item={
        "roster_date": roster_date,
        "shift_id": f"LOG#{ts}",
        "kind": kind,
        "time": now.strftime("%H:%M:%S"),
        "summary": summary,
    })


def load_events(roster_date, limit=20):
    items = table("SHIFTS_TABLE").query(
        KeyConditionExpression=Key("roster_date").eq(roster_date) & Key("shift_id").begins_with("LOG#"),
        ScanIndexForward=False, Limit=limit, ConsistentRead=True)["Items"]
    return [{"id": e["shift_id"], "kind": e.get("kind", "info"),
             "time": e.get("time", ""), "summary": e.get("summary", "")} for e in items]


def lock_id(guard_id, slot_index):
    return f"LOCK#{guard_id}#{int(slot_index)}"


def clear_shifts(roster_date, keep_logs=False):
    t = table("SHIFTS_TABLE")
    items = t.query(KeyConditionExpression=Key("roster_date").eq(roster_date))["Items"]
    with t.batch_writer() as batch:
        for it in items:
            if keep_logs and it["shift_id"].startswith("LOG#"):
                continue
            batch.delete_item(Key={"roster_date": it["roster_date"], "shift_id": it["shift_id"]})


# ---------------- demo data (same shape as frontend mockData.js) ----------------
DEMO_GUARDS = ["Ravi Kumar", "Amit Singh", "Vikram Patel", "Suresh Nair",
               "Manoj Verma", "Deepak Rao", "Karan Mehta", "Arjun Das",
               "Sanjay Iyer", "Naveen Reddy"]   # 10 guards = spare capacity for call-ins
DEMO_POSTS = [
    {"post_id": "P1", "name": "Main Gate", "exposure": "exposed", "priority": 1},
    {"post_id": "P2", "name": "Parking Gate", "exposure": "exposed", "priority": 2},
    {"post_id": "P3", "name": "Lobby Booth", "exposure": "sheltered", "priority": 3},
    {"post_id": "P4", "name": "CCTV Room", "exposure": "sheltered", "priority": 4},
]


def seed():
    g_table, p_table = table("GUARDS_TABLE"), table("POSTS_TABLE")
    for it in scan_all(g_table):
        g_table.delete_item(Key={"guard_id": it["guard_id"]})
    for it in scan_all(p_table):
        p_table.delete_item(Key={"post_id": it["post_id"]})
    for i, name in enumerate(DEMO_GUARDS, start=1):
        g_table.put_item(Item={
            "guard_id": f"G{i}", "name": name, "status": "available",
            "exposed_hours_tonight": 0, "severe_slots": 0, "total_hours": 0,
        })
    for p in DEMO_POSTS:
        p_table.put_item(Item=p)
    clear_shifts(today(), keep_logs=False)
    log_event(today(), "seed", f"Demo reset: {len(DEMO_GUARDS)} guards and {len(DEMO_POSTS)} posts seeded in DynamoDB.")
    return {"message": "Demo data reset", "guards": len(DEMO_GUARDS), "posts": len(DEMO_POSTS)}


# ---------------- roster ----------------
def load_forecast(roster_date):
    item = table("FORECASTS_TABLE").get_item(Key={"roster_date": roster_date}).get("Item")
    if not item:                                   # no forecast yet -> fetch one now
        item = build_forecast(roster_date)
    return item["slots"]


def sorted_guards():
    # sort G1, G2, ... G10 in number order (plain text sort would put G10 before G2)
    return sorted(scan_all(table("GUARDS_TABLE")), key=lambda g: int(g["guard_id"][1:]))


def sorted_posts():
    return sorted(scan_all(table("POSTS_TABLE")), key=lambda p: int(p["priority"]))


def notify_uncovered(uncovered_shifts):
    """Publish ONE SNS email when a re-plan leaves one or more slots uncovered."""
    if not uncovered_shifts:
        return 0
    topic_arn = os.environ.get("SNS_TOPIC_ARN")
    if not topic_arn:
        return 0
    first = uncovered_shifts[0]
    headline = f"FrostSentinel: {first['post_name']} {first['slot']} is uncovered. No eligible guard. Call external relief."
    if len(uncovered_shifts) == 1:
        body = f"{headline}\n"
    else:
        listing = "\n".join(f"- {s['post_name']} {s['slot']}" for s in uncovered_shifts)
        body = f"{headline}\n\nAll uncovered slots ({len(uncovered_shifts)}):\n{listing}\n"
    try:
        sns.publish(TopicArn=topic_arn, Subject=headline[:99], Message=body)
        return 1
    except ClientError as err:
        print(f"SNS uncovered alert failed: {err}")
        return 0


def generate(roster_date):
    guards, posts = sorted_guards(), sorted_posts()
    if not guards or not posts:
        return None
    slots = load_forecast(roster_date)

    # Everyone starts the night fresh and available
    plan = planner.generate_plan(roster_date, guards, posts, slots)

    clear_shifts(roster_date, keep_logs=True)
    s_table = table("SHIFTS_TABLE")
    with s_table.batch_writer() as batch:
        for s in plan:
            batch.put_item(Item={k: v for k, v in s.items() if v is not None})
            if s["guard_id"]:   # one lock per (guard, slot): this is what blocks double-booking
                batch.put_item(Item={
                    "roster_date": roster_date,
                    "shift_id": lock_id(s["guard_id"], s["slot_index"]),
                    "guard_id": s["guard_id"], "locked_for": s["shift_id"],
                })

    # Save fairness numbers on each guard
    for g in planner.guard_stats(guards, plan):
        table("GUARDS_TABLE").put_item(Item=g)
    covered = sum(1 for s in plan if s["status"] == "assigned")
    severe = sum(1 for sl in slots if sl["label"] == "Severe")
    uncovered = [s for s in plan if s["status"] != "assigned"]
    alert_sent = notify_uncovered(uncovered)
    alert_note = " (1 uncovered SNS alert sent)" if alert_sent else ""
    log_event(roster_date, "roster", f"Roster generated: {covered}/{len(plan)} slots covered ({severe} Severe window(s)){alert_note}.")
    return True


def get_roster(roster_date):
    forecast = table("FORECASTS_TABLE").get_item(Key={"roster_date": roster_date}).get("Item")
    forecast_slots = forecast["slots"] if forecast else []
    guards = sorted_guards()
    shifts = load_shifts(roster_date)
    covered = sum(1 for s in shifts if s["status"] == "assigned")

    if forecast_slots and any(s.get("status") != "assigned" for s in shifts):
        assigned = planner.assignments_from_shifts(shifts)
        enriched = []
        for s in shifts:
            if s.get("status") != "assigned":
                idx = int(s["slot_index"])
                eligible = [
                    {
                        "guard_id": g["guard_id"],
                        "name": g["name"],
                        "exposed_hours_tonight": g.get("exposed_hours_tonight", 0),
                    }
                    for g in guards
                    if planner.is_allowed(g, idx, s["exposure"], forecast_slots, assigned)
                ]
                enriched.append({**s, "eligible_guards": eligible})
            else:
                enriched.append(s)
        shifts = enriched

    return {
        "roster_date": roster_date,
        "forecast": forecast_slots,
        "cold_wave_simulated": bool(forecast and forecast.get("cold_wave_simulated")),
        "posts": sorted_posts(),
        "guards": guards,
        "shifts": shifts,
        "coverage": {"covered": covered, "total": len(shifts)},
        "events": load_events(roster_date),
        "rules": planner.RULES,
    }


def lambda_handler(event, context):
    route = event.get("routeKey", "")
    roster_date = today()
    try:
        if route == "POST /seed":
            return resp(200, seed())
        if route == "POST /roster/generate":
            if not generate(roster_date):
                return resp(400, {"error": "No guards/posts yet. Call POST /seed first."})
            return resp(200, get_roster(roster_date))
        if route == "GET /roster":
            return resp(200, get_roster(roster_date))
        return resp(404, {"error": f"Unknown route {route}"})
    except Exception as err:
        print(f"ERROR: {err}")
        return resp(500, {"error": str(err)})
