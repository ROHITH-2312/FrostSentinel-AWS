"""Forecast Lambda: fetch overnight feels-like temps, label each block, save to DynamoDB.

Triggered two ways:
  1. EventBridge schedule (automatic)
  2. POST /forecast/refresh from the website (manual / cold-wave demo)

This is rule-based, NOT machine learning.
"""
import json
import os
import urllib.request
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import boto3

# ---- Settings you can change ------------------------------------------------
LATITUDE = 28.61    # Delhi NCR. Change these two numbers to use another city.
LONGITUDE = 77.21
IST = timezone(timedelta(hours=5, minutes=30))

# (slot name, starting hour of the day)
SLOTS = [
    ("22:00-00:00", 22),
    ("00:00-02:00", 0),
    ("02:00-04:00", 2),
    ("04:00-06:00", 4),
]

# Thresholds are our assumptions, not medical facts.
SEVERE_BELOW_C = 6    # below 6C  -> Severe
COLD_UPTO_C = 12      # 6 to 12C  -> Cold, above 12C -> Normal
from planner import MAX_OUTDOOR_HOURS  # single source of truth lives in planner.py

# Fake temperatures for the "Simulate Cold Wave" switch (demo never depends on real weather)
COLD_WAVE_TEMPS = {22: 10.0, 0: 7.0, 2: 4.0, 4: 3.0}
# Used if Open-Meteo can't be reached
FALLBACK_TEMPS = {22: 14.0, 0: 11.0, 2: 8.0, 4: 7.5}

dynamodb = boto3.resource("dynamodb")


def label_from_temp(temp_c):
    """Turn a feels-like temperature into Normal / Cold / Severe."""
    if temp_c < SEVERE_BELOW_C:
        return "Severe"
    if temp_c <= COLD_UPTO_C:
        return "Cold"
    return "Normal"


def fetch_open_meteo(night_date):
    """Get feels-like temps for the night that STARTS on night_date (22:00 that day -> 06:00 next day).

    Returns {hour: temp} like {22: 9.5, 0: 8.0, 2: 6.1, 4: 5.5}.
    """
    url = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={LATITUDE}&longitude={LONGITUDE}"
        "&hourly=apparent_temperature&forecast_days=3&timezone=Asia%2FKolkata"
    )
    try:
        with urllib.request.urlopen(url, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        by_time = dict(zip(data["hourly"]["time"], data["hourly"]["apparent_temperature"]))
        next_day = (datetime.strptime(night_date, "%Y-%m-%d") + timedelta(days=1)).strftime("%Y-%m-%d")
        temps = {}
        for _, hour in SLOTS:
            day = night_date if hour >= 12 else next_day  # 22:00 is tonight, 00-04 are after midnight
            temps[hour] = round(float(by_time[f"{day}T{hour:02d}:00"]), 1)
        return temps, "open-meteo"
    except Exception as err:
        print(f"Open-Meteo failed, using fallback: {err}")
        return FALLBACK_TEMPS, "fallback"


def build_forecast(night_date, simulate_cold_wave=False, overrides=None):
    overrides = overrides or {}
    if simulate_cold_wave:
        temps, source = COLD_WAVE_TEMPS, "cold_wave_simulation"
    else:
        temps, source = fetch_open_meteo(night_date)

    slots = []
    for slot_name, hour in SLOTS:
        temp = temps[hour]
        label = label_from_temp(temp)
        # Supervisor can manually override a block's label
        if overrides.get(slot_name) in MAX_OUTDOOR_HOURS:
            label = overrides[slot_name]
        slots.append({
            "slot": slot_name,
            "feels_like_c": Decimal(str(temp)),  # DynamoDB needs Decimal, not float
            "label": label,
            "max_outdoor_hours": MAX_OUTDOOR_HOURS[label],
        })

    item = {
        "roster_date": night_date,
        "cold_wave_simulated": simulate_cold_wave,
        "source": source,
        "updated_at": datetime.now(IST).isoformat(),
        "slots": slots,
    }
    dynamodb.Table(os.environ["FORECASTS_TABLE"]).put_item(Item=item)
    if os.environ.get("SHIFTS_TABLE"):
        try:
            now = datetime.now(IST)
            severe_n = sum(1 for sl in slots if sl["label"] == "Severe")
            summary = (
                f"Extreme cold wave simulated ({severe_n} Severe window(s), 2h outdoor cap)."
                if simulate_cold_wave
                else f"Live Open-Meteo Delhi NCR forecast saved ({severe_n} Severe window(s))."
            )
            if overrides:
                summary += f" Manual overrides: {len(overrides)}."
            dynamodb.Table(os.environ["SHIFTS_TABLE"]).put_item(Item={
                "roster_date": night_date,
                "shift_id": f"LOG#{now.isoformat(timespec='milliseconds')}",
                "kind": "forecast",
                "time": now.strftime("%H:%M:%S"),
                "summary": summary,
            })
        except Exception as err:
            print(f"Activity log write skipped: {err}")
    return item


def _json(obj):
    # Decimal is not JSON-friendly, so convert it back to a number
    return json.dumps(obj, default=lambda x: float(x) if isinstance(x, Decimal) else str(x))


def lambda_handler(event, context):
    # API Gateway puts the request body in event["body"]; EventBridge has no body.
    body = {}
    if isinstance(event, dict) and event.get("body"):
        body = json.loads(event["body"]) if isinstance(event["body"], str) else event["body"]

    night_date = body.get("roster_date") or datetime.now(IST).strftime("%Y-%m-%d")
    saved = build_forecast(
        night_date,
        simulate_cold_wave=bool(body.get("simulate_cold_wave", False)),
        overrides=body.get("overrides"),
    )
    return {
        "statusCode": 200,
        "headers": {"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"},
        "body": _json({"message": "Forecast updated", "forecast": saved}),
    }
