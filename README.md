# Cityside — Dublin Retail Intelligence

A static decision-support prototype for exploring pedestrian activity, urban context, weather and retail activation resource allocation in Dublin.

## Deployment

- Published with GitHub Pages from the repository root.
- `index.html` is the production entry point.
- Lightweight source-derived zone summaries and historical audit downloads are published under `data/`.
- The browser loads compact summary files rather than the raw hourly analytical dataset.
- GitHub Actions runs the allocation regression suite before each Pages deployment; the suite checks 13 allocation scenarios, source-to-UI metric reconciliation, CSV integrity, unique DOM IDs, map failure handling, weather payload validation and interaction guards.

## Local Eco-Counter traffic

Set `ECO_COUNTER_API_KEY` in the ignored `.env.local` file and run `python server.py`. Open http://127.0.0.1:8765 and select a counting site under Settings. The local server reads the key on each API request. The panel shows the latest available aggregate count from the week of the site's last observation, with its UTC timestamp. It refreshes every 15 minutes while the page is visible. On GitHub Pages, the deployment workflow uses the GitHub Actions secret `ECO_COUNTER_API_KEY` to retrieve the latest available hourly count for each site. It publishes `data/eco_latest.json` on push and on an hourly schedule. The public panel displays both the observation time and the time of the API check. Failed refreshes leave the previous deployment available.

## Simulated business scenario

The allocation interface includes editable business assumptions: available activation teams, total budget (EUR), cost per team, maximum teams per zone, minimum opportunity-score threshold, activation type, excluded zones and an optional manual weather-review hold.

Starting assumptions are fictional: 3 teams, €1,500 budget, €300 per team, maximum 1 team per zone and a score threshold of 60. All 9 displayed zone scores are fictional placeholders and are **not calculated from historical footfall or sales**. The source analytical summary retains the tenth Newcomen Bridge zone for auditability, but it has zero 2025 observations and is excluded from the website's location and allocation views. The displayed activation windows and opportunity bands are illustrative too.

Users can change assumptions directly on the website. Settings are saved in that browser's local storage and can be exported as JSON. They are not synchronised to a server, Google Sheet or another device. The weather option is a manual review gate only; no automated weather safety decision is connected.

Full configuration: [business_scenario_defaults.json](data/business_scenario_defaults.json).

## Historical data and methodology

- DCC timestamps are UTC per the source documentation confirmed for this project; Met Éireann Phoenix Park timestamps are UTC. Join on UTC directly.
- Convert to Europe/Dublin only to derive local calendar features.
- Missing footfall is not zero. Partial-coverage counters are retained for observed periods.
- The primary candidate-zone activity index is the mean of available counter readings from counters with at least 20% full-period coverage; DCC metadata-removed counter ID 32 is excluded.
- A separate stricter sensitivity index uses counters with at least 70% coverage.
- The zone index is not total zone footfall, unique pedestrians, sales, conversion or revenue.
- Candidate zones are approved for continued model development only; they are not official commercial catchments.
- Counter operational status remains unverified except where explicit removal evidence exists.
- Weather observations are station observations; Open-Meteo is a separate model/forecast source and must be labelled accordingly.

## Calendar aggregation quality correction (v2)

The published v2 zone summaries aggregate calendar-day measures by the Europe/Dublin `local_date`, not by a combination of UTC date and local date. The earlier v1 daily output split some local calendar days at UTC/local date boundaries, creating duplicate zone-date fragments (14,910 extra rows in the audited output). The corrected v2 daily output has one row per zone and local date (25,110 rows), with expected local-calendar day counts: 366 (2020), 365 (2021–2023), 366 (2024), 365 (2025), and 319 (2026 through 15 November). The corrected 2025 summary reports 365 calendar days per zone, but observed footfall exists on only 179 days for Baggot Street Corridor and zero days for Newcomen Bridge. Newcomen Bridge is retained in the analytical audit but excluded from the website's nine-zone interface; Baggot Street Corridor remains visible with its partial coverage clearly disclosed.

Published corrected outputs: [zone summary JSON v2](data/cityside_zone_summary_v2.json), [2025 zone summary CSV v2](data/cityside_zone_latest_year_2025_v2.csv), and [local-date aggregation audit v2](data/cityside_local_date_aggregation_audit_v2.json). The original v1 outputs are retained as historical artifacts and should not be used for local-day analysis.

## Irish public holiday calendar

The dashboard's **Next public holiday** card reads the versioned static dataset [irish_public_holidays_2020_2027.json](data/irish_public_holidays_2020_2027.json), covering 2020–2027 (78 statutory dates). The calendar includes the once-off 18 March 2022 public holiday and the annual St Brigid's Day holiday from 2023. It excludes Good Friday, which is not an Irish statutory public holiday. Dates are the actual statutory dates: weekend holidays are not shifted to a substitute Monday because employees' entitlement does not create an automatic next-working-day closure. Dates for 2026–2027 are checked against the Workplace Relations Commission; the 2022 special date and February rule are grounded in S.I. No. 50/2022. Earlier years are reconstructed from the statutory rules and Easter Monday dates. The browser displays a clear unavailable state if the JSON cannot be loaded.

Sources: [Workplace Relations Commission – Public Holidays](https://www.workplacerelations.ie/en/what_you_should_know/public-holidays/) · [Irish Statute Book – S.I. No. 50/2022](https://www.irishstatutebook.ie/eli/2022/si/50/made/en/pdf).

## Data governance

- Preserve original source files and maintain reproducible transformations.
- Use verified counter IDs and documented alias rules.
- Do not sum inbound/outbound counters blindly.
- Do not infer business performance from pedestrian counts.
- Deterministic code computes allocation; AI may explain results but must not invent or calculate source metrics.
- Keep secrets and private credentials out of the public repository.

## Current limitations / next gates

1. Confirm current operational status and activation eligibility for each counter/zone.
2. Validate zone catchments with a business owner or field knowledge.
3. Replace fictional opportunity scores and activation windows with validated, transparent measures derived from the analytical dataset and a documented business objective.
4. Review business assumptions and zone eligibility in the shared Google Sheet.
5. Expand automated tests to cover source-data integrity, live-source freshness, timezone joins, weather fallback and user-input edge cases.
6. Connect real forecast and official warning checks only with clear source labels and fail-safe behaviour.


## Map and API integration status

- Map layers use the keyless OpenStreetMap standard raster tile endpoint and Esri World Street Map / World Imagery services. The former CARTO basemap endpoints were removed after the deployed map returned an API-key-required error.
- OpenStreetMap attribution is shown on the map. Its standard tile service is best-effort and subject to the OSM tile usage policy; it is suitable for prototype-level interactive viewing, not a guaranteed production SLA.
- The browser reads Open-Meteo forecasts and Met Éireann Dublin Airport observations and national warning feed status. The warning panel links to the official notices.
- DCC's public GeoJSON counter-location metadata is connected as a separate map layer. Live counts are not yet connected. The public data.gov.ie API resource publishes an API key, while the provider's developer documentation describes OAuth2 client-credentials access; the published key's role and compatibility with the live count endpoint have not yet been verified. Do not expose it in browser code or label the feed live until a successful, correctly authenticated request is tested. Historical footfall summaries remain derived from downloaded source files.
- The Pages workflow reads both Settings and Zones from the shared Google Sheet on each deployment and hourly refresh. The source register shows the last successful sync. Invalid inputs stop publication and leave the previous deployment available. Browser edits are local drafts. A change to the imported configuration starts a new draft.


## Official DCC counter-location integration

The Locations map reads a bundled copy of the 11 March 2025 GeoJSON (86 point features) from [data/dcc_counter_locations.geojson](data/dcc_counter_locations.geojson). Source: Dublin City Council via Smart Dublin, Creative Commons Attribution. Original download:
`https://data.smartdublin.ie/dataset/666ac025-f0ba-47b3-ad12-63faf1b1d4d2/resource/899fc2ca-52a2-4a6b-8817-d2726e17c9c3/download/eco-counter-locations.geojson`

The app validates the FeatureCollection and point coordinates, then exposes a separate **DCC counters** map layer. The official [counter locations CSV](https://data.smartdublin.ie/datastore/dump/f80d1ec3-e915-4ef0-988f-e3304b97dd37?format=csv) is also linked from the source register as a downloadable metadata cross-check; it is not a time-series count file. If the bundled GeoJSON cannot be loaded, the dashboard displays a source-unavailable status and keeps the existing map usable.

**Important source distinction:** the DCC GeoJSON is official counter-location metadata, not a 15-minute live count feed. The dataset page says the sensors update every 15 minutes, but the GeoJSON resource itself was last updated 11 March 2025. The public data.gov.ie API resource includes access information, while the provider's developer guide describes OAuth2 Client Credentials and a Bearer access token for live count requests. The public listing does not, by itself, prove that its displayed access value is a live bearer token or a client-secret pair. Keep the live count endpoint marked unverified until the exact auth flow and a real count response are tested. Never place credentials in public front-end JavaScript. Historical DCC CSV summaries remain a separate source-derived dataset. The existing opportunity scores and business allocation remain illustrative and must not be interpreted as official DCC measurements or live operational recommendations.

Sources:
- DCC dataset: https://data.gov.ie/dataset/pedestrian-and-cycle-counter-api-for-dublin-region
- Official counter GeoJSON: https://data.smartdublin.ie/dataset/666ac025-f0ba-47b3-ad12-63faf1b1d4d2/resource/899fc2ca-52a2-4a6b-8817-d2726e17c9c3/download/eco-counter-locations.geojson
- Eco-Counter API documentation: https://developers.eco-counter.com/
