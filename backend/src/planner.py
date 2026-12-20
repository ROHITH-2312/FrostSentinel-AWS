"""The greedy winter roster planner. Pure Python: no AWS in this file.

Keeping it pure means we can test it on a laptop and reuse it for sick-call re-planning.
All limits below are ASSUMPTIONS we chose, not medical facts. Easy to change here.
"""

SLOT_HOURS = 2             # every slot is 2 hours
MAX_SLOTS_PER_GUARD = 3    # nobody works more than 6h a night
MAX_EXPOSED_HOURS = 4      # nobody stands outdoors more than 4h a night
SEVERITY = {"Severe": 0, "Cold": 1, "Normal": 2}   # lower number = harder to fill

# ONE source of truth for the cold rule. forecast.py imports this, so the planner
# and the numbers shown on screen can never disagree.
MAX_OUTDOOR_HOURS = {"Normal": 4, "Cold": 2, "Severe": 2}

RULES = {
    "slot_hours": SLOT_HOURS,
    "max_slots_per_guard": MAX_SLOTS_PER_GUARD,
    "max_exposed_hours_per_night": MAX_EXPOSED_HOURS,
    "max_continuous_outdoor_hours": MAX_OUTDOOR_HOURS,
}


def severity(label):
    """Unknown label -> treat as hardest, so a typo never crashes the planner."""
    return SEVERITY.get(label, 0)


def assignments_from_shifts(shifts):
    """Build {guard_id: {slot_index: 'exposed'|'sheltered'}} from saved shifts."""
    assigned = {}
    for s in shifts:
        if s.get("guard_id") and s.get("status") == "assigned":
            assigned.setdefault(s["guard_id"], {})[int(s["slot_index"])] = s["exposure"]
    return assigned


def exposed_hours(assigned, guard_id):
    mine = assigned.get(guard_id, {})
    return sum(SLOT_HOURS for e in mine.values() if e == "exposed")


def is_allowed(guard, slot_idx, exposure, forecast_slots, assigned):
    """Return True if this guard may take this slot without breaking a rule."""
    gid = guard["guard_id"]
    mine = assigned.get(gid, {})

    if guard.get("status") != "available":
        return False
    if slot_idx in mine:                       # already busy in this time slot
        return False
    if len(mine) >= MAX_SLOTS_PER_GUARD:       # too many hours tonight
        return False

    if exposure == "exposed":
        if exposed_hours(assigned, gid) + SLOT_HOURS > MAX_EXPOSED_HOURS:
            return False
        # Find the run of back-to-back outdoor slots this would create
        run = [slot_idx]
        k = slot_idx - 1
        while mine.get(k) == "exposed":
            run.append(k)
            k -= 1
        k = slot_idx + 1
        while mine.get(k) == "exposed":
            run.append(k)
            k += 1
        # The coldest slot in the run decides how long a stretch is allowed
        limit = min(int(forecast_slots[i]["max_outdoor_hours"]) for i in run)
        if len(run) * SLOT_HOURS > limit:
            return False
    return True


def pick_guard(guards, slot_idx, exposure, forecast_slots, assigned, exclude=()):
    """The greedy choice: among allowed guards pick the fairest one."""
    ok = [g for g in guards
          if g["guard_id"] not in exclude
          and is_allowed(g, slot_idx, exposure, forecast_slots, assigned)]
    if not ok:
        return None

    def key(g):
        gid = g["guard_id"]
        total = len(assigned.get(gid, {}))
        exp_h = exposed_hours(assigned, gid)
        if exposure == "exposed":
            return (exp_h, total, gid)         # least exposure so far goes outside
        return (total, -exp_h, gid)            # indoor spot: warm up whoever was out most
    return min(ok, key=key)


def make_shift(roster_date, post, slot_idx, forecast_slots, guard):
    slot = forecast_slots[slot_idx]
    return {
        "roster_date": roster_date,
        "shift_id": f"{post['post_id']}#{slot['slot']}",
        "post_id": post["post_id"],
        "post_name": post["name"],
        "exposure": post["exposure"],
        "slot": slot["slot"],
        "slot_index": slot_idx,
        "weather_label": slot["label"],
        "feels_like_c": slot["feels_like_c"],
        "guard_id": guard["guard_id"] if guard else None,
        "guard_name": guard["name"] if guard else None,
        "status": "assigned" if guard else "uncovered",
    }


def generate_plan(roster_date, guards, posts, forecast_slots):
    """Fill every (post, slot) cell, hardest cells first."""
    cells = [(p, i) for p in posts for i in range(len(forecast_slots))]
    cells.sort(key=lambda c: (
        c[0]["exposure"] != "exposed",                       # outdoor posts first
        severity(forecast_slots[c[1]]["label"]),             # coldest first
        int(c[0].get("priority", 9)),
        c[1],
    ))

    assigned, shifts = {}, []
    for post, idx in cells:
        guard = pick_guard(guards, idx, post["exposure"], forecast_slots, assigned)
        if guard:
            assigned.setdefault(guard["guard_id"], {})[idx] = post["exposure"]
        shifts.append(make_shift(roster_date, post, idx, forecast_slots, guard))

    shifts.sort(key=lambda s: (s["slot_index"], s["post_id"]))
    return shifts


def replan_guard(guards, shifts, forecast_slots, sick_id):
    """A guard drops out: re-plan ONLY that guard's shifts. Everyone else stays put.

    Returns the list of changed shifts (new guard, or status 'uncovered').
    """
    guards = [{**g, "status": "unavailable"} if g["guard_id"] == sick_id else g for g in guards]
    kept = [s for s in shifts if s.get("guard_id") != sick_id]
    assigned = assignments_from_shifts(kept)
    affected = sorted(
        (s for s in shifts if s.get("guard_id") == sick_id),
        key=lambda s: (s["exposure"] != "exposed", severity(s["weather_label"]), int(s["slot_index"])),
    )
    changes = []
    for s in affected:
        idx = int(s["slot_index"])
        g = pick_guard(guards, idx, s["exposure"], forecast_slots, assigned)
        if g:
            assigned.setdefault(g["guard_id"], {})[idx] = s["exposure"]
        changes.append({
            **s,
            "guard_id": g["guard_id"] if g else None,
            "guard_name": g["name"] if g else None,
            "status": "assigned" if g else "uncovered",
        })
    return changes


def alert_message(shift, forecast_slot, replaced_name=None, app_url=None):
    """Text of the email/SNS alert for a guard's new assignment (pure, easy to test)."""
    start, end = shift["slot"].split("-")
    temp = forecast_slot["feels_like_c"]
    limit = int(forecast_slot["max_outdoor_hours"])
    if shift["exposure"] == "exposed":
        where = f"Max {limit}h outdoors, then move to a sheltered post."
    else:
        where = "This is an indoor post, so no outdoor limit applies."
    why = f" (covering for {replaced_name})" if replaced_name else ""
    subject = f"FrostSentinel: {shift['guard_name']} -> {shift['post_name']} {shift['slot']}"
    base = (app_url or "").strip().rstrip("/")
    guard_id = shift.get("guard_id")
    link_line = f"Open your duty card: {base}/#guard/{guard_id}\n" if base and guard_id else ""
    body = (
        f"Hello {shift['guard_name']},\n"
        f"New assignment{why}:\n"
        f"  Post: {shift['post_name']} ({shift['exposure']})\n"
        f"  Time: {start} to {end}\n"
        f"  Feels like: {temp} C ({shift['weather_label']})\n"
        f"  {where}\n"
        f"{link_line}"
        "Limits are planning assumptions, not medical advice. Dress warm.\n"
    )
    return subject[:99], body


def guard_stats(guards, shifts):
    """Fairness numbers per guard (exposed hours, severe-cold slots, total hours)."""
    out = []
    for g in guards:
        mine = [s for s in shifts if s.get("guard_id") == g["guard_id"] and s["status"] == "assigned"]
        out.append({
            **g,
            "exposed_hours_tonight": sum(SLOT_HOURS for s in mine if s["exposure"] == "exposed"),
            "severe_slots": sum(1 for s in mine if s["exposure"] == "exposed" and s["weather_label"] == "Severe"),
            "total_hours": SLOT_HOURS * len(mine),
        })
    return out
