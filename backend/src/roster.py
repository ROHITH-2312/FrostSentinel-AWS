"""Roster Lambda: POST /seed, POST /roster/generate, GET /roster."""
import json
import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key

import planner
from forecast import build_forecast

IST = timezone(timedelta(hours=5, minutes=30))
dynamodb = boto3.resource("dynamodb")


def table(env_name):
    return dynamodb.Table(os.environ[env_name])


def today():
    return datetime.now(IST).strftime("%Y-%m-%d")


def resp(code, body):
    return {
        "statusCode": code,
        "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
        "body": json.dumps(body, default=lambda x: float(x) if isinstance(x, Decimal) else str(x)),
    }


def scan_all(t):
    items = t.scan()["Items"]
    return items


def clear_shifts(roster_date):
    t = table("SHIFTS_TABLE")
    items = t.query(KeyConditionExpression=Key("roster_date").eq(roster_date))["Items"]
    with t.batch_writer() as batch:
        for it in items:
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
    clear_shifts(today())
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


def generate(roster_date):
    guards, posts = sorted_guards(), sorted_posts()
    if not guards or not posts:
        return None
    slots = load_forecast(roster_date)

    # Everyone starts the night fresh and available
    plan = planner.generate_plan(roster_date, guards, posts, slots)

    clear_shifts(roster_date)
    s_table = table("SHIFTS_TABLE")
    with s_table.batch_writer() as batch:
        for s in plan:
            batch.put_item(Item={k: v for k, v in s.items() if v is not None})

    # Save fairness numbers on each guard
    for g in planner.guard_stats(guards, plan):
        table("GUARDS_TABLE").put_item(Item=g)
    return True


def get_roster(roster_date):
    forecast = table("FORECASTS_TABLE").get_item(Key={"roster_date": roster_date}).get("Item")
    shifts = table("SHIFTS_TABLE").query(
        KeyConditionExpression=Key("roster_date").eq(roster_date))["Items"]
    shifts.sort(key=lambda s: (int(s["slot_index"]), s["post_id"]))
    covered = sum(1 for s in shifts if s["status"] == "assigned")
    return {
        "roster_date": roster_date,
        "forecast": forecast["slots"] if forecast else [],
        "cold_wave_simulated": bool(forecast and forecast.get("cold_wave_simulated")),
        "posts": sorted_posts(),
        "guards": sorted_guards(),
        "shifts": shifts,
        "coverage": {"covered": covered, "total": len(shifts)},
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
