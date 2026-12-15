# Cityside — Dublin Retail Intelligence

A static decision-support prototype for exploring pedestrian activity, urban context, weather and retail activation resource allocation in Dublin.

## Deployment

- Published with GitHub Pages from the repository root.
- `index.html` is the production entry point.
- Historical quality-audit downloads are published under `data/`.
- The dashboard remains a prototype: its footfall indicators, location scores, allocation outputs and report-card exports are illustrative and are **not** driven by the historical CSVs yet.

## Historical source audit (uploaded source files)

The project has completed an initial structural audit of the supplied DCC pedestrian-count files for 2020–2026 and the DCC counter metadata dated 18 July 2023.

Published audit files:
- [Counter-year coverage audit](data/counter_year_coverage_audit.csv)
- [Yearly counter match summary](data/counter_year_match_summary.csv)

Matching uses normalized counter names (case, punctuation and parenthetical status notes normalized). A match is not proof of operational status. Missing values are not zero. IN/OUT direction series are not summed. The 2025 duplicate upload and overlapping 2026 files must not be appended. Footfall timestamps have not been assigned a timezone pending confirmation from source documentation.

## Current integration status

| Source | Status |
|---|---|
| DCC footfall history | Source files audited; not integrated into dashboard |
| DCC counter metadata | Imported for audit; operational status not fully verified |
| Counter-to-zone mapping | Provisional candidate groupings; not approved |
| Met Éireann Phoenix Park hourly observations | File profiled; timezone-aware join not completed |
| Open-Meteo | Prototype weather feed only; distinguish forecast/model from station observation |
| Irish public holidays | Derived calendar prepared; validate dates and substitute-day treatment before analytical use |
| Business constraints | Template exists; real approved values / live Google Sheet not connected |

## Data integrity and decision governance

- Never treat missing footfall as zero.
- Preserve raw source files unchanged; derived data must be reproducible.
- Use verified counter identifiers and documented alias rules.
- Do not aggregate directional IN/OUT counts unless the metric definition explicitly requires it.
- Do not join local-time footfall to UTC weather until timezone semantics are confirmed.
- Candidate zones must be validated before zone-level aggregation.
- Footfall is a traffic proxy, not sales or revenue.
- Keep sample values visibly labelled; no sample values may drive real deployment decisions.
- The decision engine must compute recommendations deterministically; AI may explain results but must not invent or calculate source metrics.
- Keep secrets and private credentials out of the repository.

## Next integration gates

1. Confirm DCC timestamp timezone and DST representation.
2. Resolve counter operational status / removed-device notes.
3. Approve counter-to-zone mapping.
4. Build and independently validate normalized hourly and zone-level datasets.
5. Connect approved business constraints and live weather sources.
6. Replace illustrative dashboard outputs only after the above tests pass.


## Validated zone summaries (prototype v0.5)

Published lightweight, source-derived assets:
- `data/cityside_zone_summary_v1.json` — compact metadata and latest complete-year (2025) candidate-zone summaries.
- `data/cityside_zone_latest_year_2025.csv` — 2025 zone summary for download.

Method:
- DCC timestamps are UTC per the source documentation confirmed for this project; Met Éireann Phoenix Park timestamps are UTC. Join on UTC directly.
- Convert to Europe/Dublin only for local calendar fields.
- Retain partial-coverage counters for periods where readings exist. Missing is not zero.
- Primary candidate-zone activity index uses the mean of available counter readings from counters with at least 20% full-period coverage; DCC metadata-removed counter ID 32 is excluded.
- A separate stricter sensitivity index uses counters with at least 70% full-period coverage.
- Do not interpret the zone index as total zone footfall, unique pedestrians, sales, conversion or revenue.
- Candidate zones remain provisional. Newcomen Bridge (ZONE_07A) has no usable 2025 readings in the selected data period; this is not a recommendation to deploy there.
- Dashboard allocation and opportunity ranking remain illustrative until zone boundaries and business constraints are approved.
