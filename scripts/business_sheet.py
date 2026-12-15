"""Embed the validated Cityside Google Sheets settings in the Pages build."""
import datetime as dt
import io
import json
import math
import sys
from pathlib import Path
from urllib.request import urlopen

from openpyxl import load_workbook

SHEET = "https://docs.google.com/spreadsheets/d/1oLcYRh3ZmiKlmOZhLPG-WxI9QUq_pjdz9M_5vexrU3A"


def records(sheet, columns):
    rows = iter(sheet.values)
    header = next(rows)
    positions = [header.index(column) for column in columns]
    for row in rows:
        values = tuple(row[i] for i in positions)
        if any(v is not None for v in values):
            yield values


def number(value, name, minimum=0, maximum=2**53-1, integer=False):
    if type(value) not in (float, int) or not math.isfinite(value) or not minimum <= value <= maximum:
        raise ValueError(f"Invalid number for {name}")
    if integer and value != int(value):
        raise ValueError(f"{name} requires a whole number")
    return int(value) if integer else value


def snapshot(book):
    pairs = list(records(book["Settings"], ["parameter", "value"]))
    params = dict(pairs)
    if len(params) != len(pairs):
        raise ValueError("Duplicate Settings parameter")
    settings = {
        "teams": number(params["available_teams"], "teams", integer=True),
        "budget": number(params["total_budget_eur"], "budget"),
        "costPerTeam": number(params["cost_per_team_eur"], "cost"),
        "maxPerZone": number(params["max_teams_per_zone"], "zone cap", minimum=1, integer=True),
        "threshold": number(params["minimum_opportunity_score"], "threshold", maximum=100),
        "activation": params["activation_type"],
        "weatherMode": params["weather_mode"],
    }
    if settings["activation"] not in {"Outdoor activation", "Mixed activation", "Indoor promotion"}:
        raise ValueError("Unknown activation type")
    if settings["weatherMode"] not in {"none", "manual"}:
        raise ValueError("Unknown weather mode")
    defaults = json.loads(Path("data/business_scenario_defaults.json").read_text(encoding="utf-8"))
    names = {row["zone_id"]: row["zone_name"] for row in defaults["zone_opportunity_scores"]}
    scores, excluded = {}, []
    for zone, name, eligible, score in records(book["Zones"], ["zone_id", "zone_name", "eligible", "illustrative_score"]):
        if zone not in names or names[zone] != name or name in scores:
            raise ValueError(f"Unknown or duplicate zone: {zone}")
        if type(eligible) is not bool:
            raise ValueError(f"Expected TRUE/FALSE for {zone}")
        scores[name] = number(score, zone, maximum=100)
        if not eligible:
            excluded.append(name)
    if len(scores) != len(names):
        raise ValueError("Incomplete Zones tab")
    settings["excludedZones"] = ", ".join(excluded)
    return {"settings": settings, "scores": scores, "checkedAt": dt.datetime.now(dt.timezone.utc).isoformat()}


if __name__ == "__main__":
    with urlopen(SHEET + "/export?format=xlsx", timeout=30) as response:
        book = load_workbook(io.BytesIO(response.read()), read_only=True, data_only=True)
    payload = json.dumps(snapshot(book), ensure_ascii=True, allow_nan=False).replace("<", "\\u003c")
    page = Path(sys.argv[1])
    html = page.read_text(encoding="utf-8")
    marker = "const BUSINESS_SHEET = null;"
    if html.count(marker) != 1:
        raise ValueError("Missing Google Sheets integration point")
    page.write_text(html.replace(marker, "const BUSINESS_SHEET = " + payload + ";"), encoding="utf-8")
