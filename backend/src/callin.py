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
import time
from concurrent.futures import ThreadPoolExecutor

import boto3
from boto3.dynamodb.conditions import Key
from boto3.dynamodb.types import TypeSerializer
from botocore.exceptions import ClientError

import planner
from roster import (generate, get_roster, load_forecast, load_shifts, lock_id,
                    log_event, notify_uncovered, resp, sorted_guards, table, today)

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
            wait()      # demo only: fire both simultaneous attempts together
        start_ms = int(time.time() * 1000)
        try:
            transact_assign(roster_date, shift, guard, old_guard_id)
            attempts.append({
                "guard": guard["name"],
                "outcome": "LOCK_ACQUIRED",
                "start_ms": start_ms,
                "aws_error": None,
            })
            return {"shift_id": shift["shift_id"], "slot": shift["slot"], "post_name": shift["post_name"],
                    "slot_index": idx, "old_guard": shift.get("guard_name"), "new_guard_id": guard["guard_id"],
                    "new_guard": guard["name"], "status": "assigned", "attempts": attempts}
        except ClientError as err:
            code = err.response["Error"]["Code"]
            if code != "TransactionCanceledException":
                raise
            reasons = [r.get("Code") for r in err.response.get("CancellationReasons", []) if r.get("Code") and r.get("Code") != "None"]
            aws_error = f"{code} ({', '.join(reasons)})" if reasons else f"{code} (ConditionalCheckFailed)"
            attempts.append({
                "guard": guard["name"],
                "outcome": "ConditionalCheckFailed",
                "start_ms": start_ms,
                "aws_error": aws_error,
            })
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
    app_url = os.environ.get("APP_URL", "")
    for r in results:
        if r["status"] != "assigned":
            continue
        shift = next(s for s in load_shifts(today()) if s["shift_id"] == r["shift_id"])
        subject, body = planner.alert_message(
            shift, forecast_slots[r["slot_index"]], sick_name, app_url=app_url
        )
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
    uncovered_results = [r for r in results if r["status"] != "assigned"]
    uncovered_alerts = notify_uncovered(uncovered_results)
    repls = ", ".join(f"{r['new_guard']} ({r['post_name']})" for r in results if r["status"] == "assigned") or "no eligible replacement"
    alert_suffix = f", {uncovered_alerts} uncovered alert sent" if uncovered_alerts else ""
    log_event(
        roster_date,
        "callin",
        f"{sick['name']} marked absent -> {len(results)} slot(s) re-planned, {len(shifts) - len(results)} untouched -> {repls} ({emails} SNS email sent{alert_suffix}).",
    )

    return 200, {
        "guard_id": guard_id, "guard_name": sick["name"],
        "slots_changed": len(results), "slots_untouched": len(shifts) - len(results),
        "changes": results, "emails_sent": emails + uncovered_alerts,
        "uncovered_alert_sent": bool(uncovered_alerts),
        "roster": get_roster(roster_date),
    }


def mark_available(roster_date, guard_id):
    """Restore an absent guard to available and fill ONLY uncovered slots via TransactWriteItems."""
    guards = sorted_guards()
    guard = next((g for g in guards if g["guard_id"] == guard_id), None)
    if not guard:
        return 404, {"error": f"Unknown guard {guard_id}"}
    shifts = load_shifts(roster_date)
    if not shifts:
        return 400, {"error": "No roster yet. Call POST /roster/generate first."}

    table("GUARDS_TABLE").update_item(
        Key={"guard_id": guard_id},
        UpdateExpression="SET #s = :a",
        ExpressionAttributeNames={"#s": "status"},
        ExpressionAttributeValues={":a": "available"},
    )

    forecast_slots = load_forecast(roster_date)
    uncovered = sorted(
        (s for s in shifts if s.get("status") != "assigned"),
        key=lambda s: (s["exposure"] != "exposed", planner.severity(s["weather_label"]), int(s["slot_index"])),
    )

    # Fill ONLY uncovered shifts using existing planner + TransactWriteItems lock (old_guard_id=None)
    results = [assign_with_retry(roster_date, s, forecast_slots, None) for s in uncovered]
    filled = [r for r in results if r["status"] == "assigned"]
    refresh_stats(roster_date)
    emails = notify(filled, forecast_slots, None)

    untouched = len(shifts) - len(filled)
    remaining_uncovered = len(uncovered) - len(filled)
    filled_desc = ", ".join(f"{r['new_guard']} ({r['post_name']} {r['slot']})" for r in filled) or "no uncovered slots filled"
    log_event(
        roster_date,
        "available",
        f"{guard['name']} marked available -> {len(filled)} uncovered slot(s) filled, {untouched} existing untouched, {remaining_uncovered} still uncovered -> {filled_desc} ({emails} SNS email sent).",
    )

    return 200, {
        "guard_id": guard_id,
        "guard_name": guard["name"],
        "slots_filled": len(filled),
        "slots_untouched": untouched,
        "uncovered_remaining": remaining_uncovered,
        "changes": filled,
        "emails_sent": emails,
        "roster": get_roster(roster_date),
    }


def manual_assign(roster_date, shift_id, guard_id):
    """Assign an eligible guard to an uncovered shift using TransactWriteItems (no rule overrides)."""
    shifts = load_shifts(roster_date)
    if not shifts:
        return 400, {"error": "No roster yet. Call POST /roster/generate first."}
    shift = next((s for s in shifts if s["shift_id"] == shift_id), None)
    if not shift:
        return 404, {"error": f"Unknown shift {shift_id}"}
    if shift.get("status") == "assigned":
        return 409, {"error": f"{shift['post_name']} ({shift['slot']}) is already covered."}

    guards = sorted_guards()
    guard = next((g for g in guards if g["guard_id"] == guard_id), None)
    if not guard:
        return 404, {"error": f"Unknown guard {guard_id}"}

    forecast_slots = load_forecast(roster_date)
    assigned = planner.assignments_from_shifts(shifts)
    idx = int(shift["slot_index"])
    if not planner.is_allowed(guard, idx, shift["exposure"], forecast_slots, assigned):
        return 400, {"error": f"{guard['name']} is not eligible for {shift['post_name']} ({shift['slot']}) under planner rules."}

    try:
        transact_assign(roster_date, shift, guard, None)
    except ClientError as err:
        if err.response["Error"]["Code"] == "TransactionCanceledException":
            return 409, {"error": "Slot or guard lock changed concurrently. Refresh and try again."}
        raise

    refresh_stats(roster_date)
    emails = notify([{"shift_id": shift["shift_id"], "slot_index": idx, "status": "assigned"}], forecast_slots, None)
    log_event(
        roster_date,
        "manual",
        f"Manual assign: {guard['name']} -> {shift['post_name']} ({shift['slot']}) via DynamoDB lock ({emails} SNS email sent).",
    )
    return 200, {
        "shift_id": shift_id,
        "guard_id": guard_id,
        "guard_name": guard["name"],
        "post_name": shift["post_name"],
        "slot": shift["slot"],
        "emails_sent": emails,
        "roster": get_roster(roster_date),
    }


def _run_without_lock_scratch(roster_date, posts, contested, slot_label):
    """Plain DynamoDB put_item race on an isolated DEMO# partition key (deleted in finally).

    Never writes double-bookings into the real roster partition key.
    """
    demo_pk = f"DEMO#{roster_date}#{int(time.time() * 1000)}"
    barrier = threading.Barrier(2)

    def plain_write(attempt_id, post_item):
        barrier.wait()
        start_ms = int(time.time() * 1000)
        table("SHIFTS_TABLE").put_item(Item={
            "roster_date": demo_pk,
            "shift_id": f"DEMO#{post_item['post_id']}#{slot_label}",
            "post_name": post_item["post_name"],
            "guard_id": contested["guard_id"],
            "guard_name": contested["name"],
            "status": "assigned",
        })
        return {
            "attempt_id": attempt_id,
            "post": post_item["post_name"],
            "guard": contested["name"],
            "start_ms": start_ms,
            "outcome": "written",
            "aws_error": None,
        }

    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(plain_write, "W1", posts[0])
            f2 = pool.submit(plain_write, "W2", posts[1])
            attempts = [f1.result(), f2.result()]
        written = table("SHIFTS_TABLE").query(
            KeyConditionExpression=Key("roster_date").eq(demo_pk),
            ConsistentRead=True,
        )["Items"]
        dup_posts = [it["post_name"] for it in written if it.get("guard_id") == contested["guard_id"]]
        return {
            "attempts": attempts,
            "posts_assigned_to_guard": len(dup_posts),
            "assigned_posts": dup_posts,
            "double_booked": len(dup_posts) > 1,
        }
    finally:
        # Always remove scratch DEMO# rows so DynamoDB stays completely clean
        t = table("SHIFTS_TABLE")
        leftovers = t.query(KeyConditionExpression=Key("roster_date").eq(demo_pk), ConsistentRead=True)["Items"]
        for it in leftovers:
            t.delete_item(Key={"roster_date": it["roster_date"], "shift_id": it["shift_id"]})


def demo_conflict(roster_date):
    """Two simultaneous threads inside one Lambda attempt to assign the SAME guard to two posts."""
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

    slot_label = forecast_slots[idx]["slot"]

    # 1. Control run: WITHOUT lock (plain writes on isolated DEMO# scratch partition, cleaned up in finally)
    without_lock = _run_without_lock_scratch(roster_date, freed, contested, slot_label)

    # 2. Protected run: WITH DynamoDB TransactWriteItems lock on real Shifts table
    barrier = threading.Barrier(2)
    with ThreadPoolExecutor(max_workers=2) as pool:
        fa = pool.submit(assign_with_retry, roster_date, freed[0], forecast_slots, None, contested, barrier.wait)
        fb = pool.submit(assign_with_retry, roster_date, freed[1], forecast_slots, None, contested, barrier.wait)
        results = [fa.result(), fb.result()]

    results.sort(key=lambda r: r["attempts"][0]["outcome"] != "LOCK_ACQUIRED")  # winner first
    winner, loser = results

    # Read back real LOCK# items for this guard + slot from DynamoDB with ConsistentRead
    expected_lock = lock_id(contested["guard_id"], idx)
    lock_items = table("SHIFTS_TABLE").query(
        KeyConditionExpression=Key("roster_date").eq(roster_date) & Key("shift_id").eq(expected_lock),
        ConsistentRead=True,
    )["Items"]

    with_lock_attempts = [
        {
            "attempt_id": "A1",
            "post": winner["post_name"],
            "guard": contested["name"],
            "start_ms": winner["attempts"][0].get("start_ms"),
            "outcome": "acquired",
            "aws_error": None,
            "final_guard": winner["new_guard"],
        },
        {
            "attempt_id": "A2",
            "post": loser["post_name"],
            "guard": contested["name"],
            "start_ms": loser["attempts"][0].get("start_ms"),
            "outcome": "blocked" if loser["attempts"][0]["outcome"] != "LOCK_ACQUIRED" else "acquired",
            "aws_error": loser["attempts"][0].get("aws_error"),
            "final_guard": loser["new_guard"],
        },
    ]

    def describe(r):
        return {"post": r["post_name"], "contested_guard": contested["name"],
                "first_attempt": r["attempts"][0]["outcome"],
                "final_guard": r["new_guard"], "attempts": r["attempts"], "status": r["status"]}

    refresh_stats(roster_date)
    summary = (f"{contested['name']} had two simultaneous attempts in {slot_label}. "
               f"DynamoDB lock let {winner['post_name']} succeed and blocked {loser['post_name']}, "
               f"which safely assigned {loser['new_guard'] or 'nobody'}.")
    log_event(roster_date, "conflict", f"Conflict lock ({slot_label}): {summary}")
    return 200, {
        "slot": slot_label,
        "contested_guard": contested["name"],
        "contested_guard_id": contested["guard_id"],
        "concurrency_model": "two_threads_one_lambda",
        "without_lock": without_lock,
        "with_lock": {
            "attempts": with_lock_attempts,
            "lock_key": expected_lock,
            "lock_count": len(lock_items),
            "locked_for": lock_items[0].get("locked_for") if lock_items else None,
        },
        "request_a": describe(winner),
        "request_b": describe(loser),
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
        if route == "POST /guard/available":
            if not body.get("guard_id"):
                return resp(400, {"error": "guard_id is required"})
            code, data = mark_available(today(), body["guard_id"])
            return resp(code, data)
        if route == "POST /shift/assign":
            if not body.get("shift_id") or not body.get("guard_id"):
                return resp(400, {"error": "shift_id and guard_id are required"})
            code, data = manual_assign(today(), body["shift_id"], body["guard_id"])
            return resp(code, data)
        if route == "POST /demo/conflict":
            code, data = demo_conflict(today())
            return resp(code, data)
        return resp(404, {"error": f"Unknown route {route}"})
    except Exception as err:
        print(f"ERROR: {err}")
        return resp(500, {"error": str(err)})
