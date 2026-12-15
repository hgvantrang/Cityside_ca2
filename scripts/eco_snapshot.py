"""Build the public latest-count snapshot from the Eco-Counter v2 API."""
import datetime as dt
import json
import math
import os
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def get(route, **params):
    url = "https://api.eco-counter.com/api/v2/" + route + "?" + urlencode(params)
    request = Request(url, headers={"X-API-KEY": os.environ["ECO_COUNTER_API_KEY"], "Accept": "application/json"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=25) as response:
                data = json.load(response)
                remaining = response.headers.get("X-RateLimit-Remaining", "")
                reset = response.headers.get("X-RateLimit-Reset", "60")
            if remaining.isdigit() and int(remaining) < 3:
                time.sleep(min(120, int(reset)) + 2 if reset.isdigit() else 62)
            return data
        except HTTPError as error:
            if error.code not in {429, 500, 502, 503, 504} or attempt == 2:
                raise
            delay = error.headers.get("Retry-After") or error.headers.get("X-RateLimit-Reset", "")
            if error.code == 429:
                time.sleep(min(120, int(delay)) + 2 if delay.isdigit() else 62)
            else:
                time.sleep(2 ** attempt)
        except (TimeoutError, URLError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def latest(site):
    result = {"id": site["id"], "name": site["name"], "timestamp": None, "count": None}
    if site.get("lastData"):
        day = dt.date.fromisoformat(site["lastData"][:10])
        rows = get("history/traffic/aggregated", siteId=site["id"],
                   startDate=day - dt.timedelta(days=6), endDate=day + dt.timedelta(days=1),
                   step="PT1H", granularity="PT1H")
        points = (p for row in rows for p in row["data"]
                  if isinstance(p.get("traffic", {}).get("counts"), (int, float))
                  and math.isfinite(p["traffic"]["counts"]))
        last = max(points, key=lambda p: dt.datetime.fromisoformat(p["timestamp"]), default=None)
        if last:
            result.update(timestamp=last["timestamp"], count=last["traffic"]["counts"])
    return result


def build():
    sites = {}
    page = 1
    while True:
        batch = get("sites", page=page, pageSize=100, sortBy="id", orderBy="asc")
        for site in batch:
            if site["id"] in sites:
                raise ValueError("Duplicate site in pagination")
            sites[site["id"]] = site
        if len(batch) < 100:
            break
        page += 1
    results = [latest(site) for site in sites.values()]
    results.sort(key=lambda s: s["timestamp"] or "", reverse=True)
    if not any(site["timestamp"] for site in results):
        raise ValueError("No verified traffic observations available for publication")
    print(f"Retrieved {len(results)} sites from Eco-Counter")
    return {"updatedAt": dt.datetime.now(dt.timezone.utc).isoformat(), "sites": results}


if __name__ == "__main__":
    Path(sys.argv[1]).write_text(json.dumps(build(), allow_nan=False), encoding="utf-8")
