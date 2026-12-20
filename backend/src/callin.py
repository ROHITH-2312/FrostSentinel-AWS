"""Call-in Lambda: POST /callin and POST /demo/conflict.

THE showpiece: a DynamoDB transaction that does two things atomically
  1. moves the shift to the new guard (only if the old guard is still on it)
  2. creates a LOCK item for (new guard, time slot) (only if it does not exist yet)
If any condition fails, NOTHING is written, so one guard can never be on two posts
in the same time slot, even when two requests arrive at the same moment.
"""
import json
import os
import threading
from concurrent.futures import ThreadPoolExecutor

import boto3
from boto3.dynamodb.types import TypeSerializer
from botocore.exceptions import ClientError

import planner
from roster import (generate, get_roster, load_forecast, load_shifts, lock_id,
                    log_event, resp, sorted_guards, table, today)

client = boto3.client("dynamodb")
sns = boto3.client("sns")
_ser = TypeSerializer()


def ser(d):
    return {k: _ser.serialize(v) for k, v in d.items()}


def transact_assign(roster_date, shift, new_guard, old_guard_id):
    """Atomic move. Raises TransactionCanceledException if someone beat us to it."""
    t = os.environ["SHIFTS_TABLE"]
    idx = int(shift["slot_index"])
    key = {"roster_date": roster_date, "shift_id": shift["shift_id"]}
    names = {"#s": "status"}

    if old_guard_id:
        cond, cond_vals = "guard_id = :old", {":old": old_guard_id}
    else:
        cond, cond_vals = "attribute_not_exists(guard_id)", {}

    if new_guard:
        update = {
            "TableName": t, "Key": ser(key),
            "UpdateExpression": "SET guard_id = :g, guard_name = :n, #s = :a",
            "ConditionExpression": cond, "ExpressionAttributeNames": names,
            "ExpressionAttributeValues": ser({":g": new_guard["guard_id"], ":n": new_guard["name"],
                                              ":a": "assigned", **cond_vals}),
        }
    else:
        update = {
            "TableName": t, "Key": ser(key),
            "UpdateExpression": "SET #s = :u REMOVE guard_id, guard_name",
            "ConditionExpression": cond, "ExpressionAttributeNames": names,
            "ExpressionAttributeValues": ser({":u": "uncovered", **cond_vals}),
        }
    ops = [{"Update": update}]
    if new_guard:
        ops.append({"Put": {
            "TableName": t,
            "Item": ser({"roster_date": roster_date, "shift_id": lock_id(new_guard["guard_id"], idx),
                         "guard_id": new_guard["guard_id"], "locked_for": shift["shift_id"]}),
            "ConditionExpression": "attribute_not_exists(shift_id)",   # <- the double-booking guard
        }})
    if old_guard_id:
        ops.append({"Delete": {"TableName": t,
                               "Key": ser({"roster_date": roster_date,
                                           "shift_id": lock_id(old_guard_id, idx)})}})
    client.transact_write_items(TransactItems=ops)


def assign_with_retry(roster_date, shift, forecast_slots, old_guard_id,
                      first_choice=None, wait=None, max_tries=6):
    """Find a replacement for one shift. If a lock is lost, re-read and try the next best guard."""
    idx = int(shift["slot_index"])
    tried, attempts = set(), []
    for n in range(max_tries):
        guards = sorted_guards()
        assigned = planner.assignments_from_shifts(load_shifts(roster_date))
        if n == 0 and first_choice:
            guard = first_choice
        else:
            guard = planner.pick_guard(guards, idx, shift["exposure"], forecast_slots, assigned, exclude=tried)
        if guard is None:
            break
        if n == 0 and wait:
            wait()      # demo only: make both requests fire at the same instant
        try:
            transact_assign(roster_date, shift, guard, old_guard_id)
            attempts.append({"guard": guard["name"], "outcome": "LOCK_ACQUIRED"})
            return {"shift_id": shift["shift_id"], "slot": shift["slot"], "post_name": shift["post_name"],
                    "slot_index": idx, "old_guard": shift.get("guard_name"), "new_guard_id": guard["guard_id"],
                    "new_guard": guard["name"], "status": "assigned", "attempts": attempts}
        except ClientError as err:
            if err.response["Error"]["Code"] != "TransactionCanceledException":
                raise
            attempts.append({"guard": guard["name"], "outcome": "ConditionalCheckFailed"})
            tried.add(guard["guard_id"])

    # nobody eligible: mark uncovered so the supervisor sees it clearly
    try:
        transact_assign(roster_date, shift, None, old_guard_id)
    except ClientError:
        pass
    return {"shift_id": shift["shift_id"], "slot": shift["slot"], "post_name": shift["post_name"],
            "slot_index": idx, "old_guard": shift.get("guard_name"), "new_guard": None,
            "status": "uncovered", "attempts": attempts}


def refresh_stats(roster_date):
    guards = sorted_guards()
    for g in planner.guard_stats(guards, load_shifts(roster_date)):
        table("GUARDS_TABLE").put_item(Item=g)


def notify(results, forecast_slots, sick_name):
    sent = 0
    for r in results:
        if r["status"] != "assigned":
            continue
        shift = next(s for s in load_shifts(today()) if s["shift_id"] == r["shift_id"])
        subject, body = planner.alert_message(shift, forecast_slots[r["slot_index"]], sick_name)
        try:
            sns.publish(TopicArn=os.environ["SNS_TOPIC_ARN"], Subject=subject, Message=body)
            sent += 1
        except ClientError as err:
            print(f"SNS failed: {err}")
    return sent


def callin(roster_date, guard_id):
    guards = sorted_guards()
    sick = next((g for g in guards if g["guard_id"] == guard_id), None)
    if not sick:
        return 404, {"error": f"Unknown guard {guard_id}"}
    shifts = load_shifts(roster_date)
    if not shifts:
        return 400, {"error": "No roster yet. Call POST /roster/generate first."}

    # 1. mark unavailable FIRST so nobody can pick this guard again
    table("GUARDS_TABLE").update_item(
        Key={"guard_id": guard_id}, UpdateExpression="SET #s = :u",
        ExpressionAttributeNames={"#s": "status"}, ExpressionAttributeValues={":u": "unavailable"})

    forecast_slots = load_forecast(roster_date)
    affected = sorted(
        (s for s in shifts if s.get("guard_id") == guard_id),
        key=lambda s: (s["exposure"] != "exposed", planner.severity(s["weather_label"]), int(s["slot_index"])))

    # 2. re-plan ONLY this guard's slots
    results = [assign_with_retry(roster_date, s, forecast_slots, guard_id) for s in affected]
    refresh_stats(roster_date)
    emails = notify(results, forecast_slots, sick["name"])
    repls = ", ".join(f"{r['new_guard']} ({r['post_name']})" for r in results if r["status"] == "assigned") or "no eligible replacement"
    log_event(
        roster_date,
        "callin",
        f"{sick['name']} marked absent -> {len(results)} slot(s) re-planned, {len(shifts) - len(results)} untouched -> {repls} ({emails} SNS email sent).",
    )

    return 200, {
        "guard_id": guard_id, "guard_name": sick["name"],
        "slots_changed": len(results), "slots_untouched": len(shifts) - len(results),
        "changes": results, "emails_sent": emails,
        "roster": get_roster(roster_date),
    }


def demo_conflict(roster_date):
    """Two supervisors' requests both try to give the SAME guard to two different posts at once."""
    shifts = load_shifts(roster_date)
    if not shifts:
        generate(roster_date)
        shifts = load_shifts(roster_date)
    forecast_slots = load_forecast(roster_date)

    # pick the coldest time slot that has two outdoor posts
    outdoor = {}
    for s in shifts:
        if s["exposure"] == "exposed":
            outdoor.setdefault(int(s["slot_index"]), []).append(s)
    candidates = [i for i, v in outdoor.items() if len(v) >= 2]
    if not candidates:
        return 400, {"error": "Need two outdoor posts in one slot."}
    idx = min(candidates, key=lambda i: (planner.severity(forecast_slots[i]["label"]), i))
    a, b = outdoor[idx][0], outdoor[idx][1]

    # free both posts (as if both guards just called in), then find ONE contested guard
    freed = []
    for s in (a, b):
        transact_assign(roster_date, s, None, s["guard_id"])
        freed.append({**{k: v for k, v in s.items() if k not in ("guard_id", "guard_name")}, "status": "uncovered"})
    guards = sorted_guards()
    assigned = planner.assignments_from_shifts(load_shifts(roster_date))
    contested = planner.pick_guard(guards, idx, "exposed", forecast_slots, assigned)
    if not contested:
        return 400, {"error": "No free guard to contest."}

    barrier = threading.Barrier(2)
    with ThreadPoolExecutor(max_workers=2) as pool:
        fa = pool.submit(assign_with_retry, roster_date, freed[0], forecast_slots, None, contested, barrier.wait)
        fb = pool.submit(assign_with_retry, roster_date, freed[1], forecast_slots, None, contested, barrier.wait)
        results = [fa.result(), fb.result()]

    results.sort(key=lambda r: r["attempts"][0]["outcome"] != "LOCK_ACQUIRED")  # winner first
    winner, loser = results

    def describe(r):
        return {"post": r["post_name"], "contested_guard": contested["name"],
                "first_attempt": r["attempts"][0]["outcome"],
                "final_guard": r["new_guard"], "attempts": r["attempts"], "status": r["status"]}

    refresh_stats(roster_date)
    summary = (f"{contested['name']} was claimed for two posts at the same instant. "
               f"DynamoDB let one succeed and blocked the other, which safely got "
               f"{loser['new_guard'] or 'nobody'}.")
    log_event(roster_date, "conflict", f"Conflict lock ({forecast_slots[idx]['slot']}): {summary}")
    return 200, {
        "slot": forecast_slots[idx]["slot"], "contested_guard": contested["name"],
        "request_a": describe(winner), "request_b": describe(loser),
        "summary": summary,
        "roster": get_roster(roster_date),
    }


def lambda_handler(event, context):
    route = event.get("routeKey", "")
    body = {}
    if event.get("body"):
        body = json.loads(event["body"]) if isinstance(event["body"], str) else event["body"]
    try:
        if route == "POST /callin":
            if not body.get("guard_id"):
                return resp(400, {"error": "guard_id is required"})
            code, data = callin(today(), body["guard_id"])
            return resp(code, data)
        if route == "POST /demo/conflict":
            code, data = demo_conflict(today())
            return resp(code, data)
        return resp(404, {"error": f"Unknown route {route}"})
    except Exception as err:
        print(f"ERROR: {err}")
        return resp(500, {"error": str(err)})
