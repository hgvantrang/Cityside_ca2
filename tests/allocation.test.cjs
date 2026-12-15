'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const parseWeatherTime = vm.runInNewContext(html.slice(html.indexOf('const T = s =>'), html.indexOf('const hm =')) + 'T');
assert.equal(parseWeatherTime('2026-12-15T15:00'), Date.UTC(2026, 11, 15, 15));
assert.ok(Number.isNaN(parseWeatherTime('2026-02-30T15:00')));
const holidayPattern = html.match(/filter\(h => (\/[^/]+\/).test\(h.date\)/)[1];
assert.ok(vm.runInNewContext(holidayPattern).test('2026-12-25'));
assert.ok(!vm.runInNewContext(holidayPattern).test('25/12/2026'));
const register = fs.readFileSync(path.join(__dirname, '..', 'data', 'dcc_counter_locations.csv'), 'utf8');
assert.ok(register.startsWith('_id,Bike Counter Locations,Latitude,Longitude,Setup Date,User Type'));
assert.ok(register.includes('Aston Quay/Fitzgeralds'));
assert.ok(html.includes('href="data/dcc_counter_locations.csv"'));
const holidays = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'irish_public_holidays_2020_2027.json'), 'utf8'));
assert.equal(holidays.coverage_start, '2020-01-01');
assert.equal(holidays.coverage_end, '2027-12-31');
assert.equal(holidays.holidays.length, 78, 'Holiday calendar must include all 2020–2027 dates, including the 2022 one-off.');
assert.equal(new Set(holidays.holidays.map(h => h.date)).size, holidays.holidays.length, 'Holiday dates must be unique.');
assert.ok(holidays.holidays.every(h => /^\d{4}-\d{2}-\d{2}$/.test(h.date) && Number.isInteger(h.year) && h.date.startsWith(String(h.year))), 'Every holiday must have an ISO date and matching year.');
assert.ok(holidays.holidays.some(h => h.date === '2022-03-18'), 'The once-off 2022 public holiday must be included.');
assert.ok(holidays.holidays.some(h => h.date === '2023-02-06' && h.name === "St Brigid's Day"), 'The new annual February public holiday must begin in 2023.');
assert.ok(!holidays.holidays.some(h => h.name === 'Good Friday'), 'Good Friday must not be classified as a statutory public holiday.');
assert.ok(html.includes('data/irish_public_holidays_2020_2027.json'), 'Dashboard must load the sourced public holiday calendar.');
assert.ok(!html.includes('X-API-KEY') && !html.includes('id="ecoApiKey"'), 'Browser must use the local server for Eco-Counter authentication.');
assert.ok(html.includes("ecoGet('history/traffic/aggregated'"), 'Dashboard must request observed traffic.');

assert.ok(html.includes('Public holiday calendar could not be loaded'), 'Holiday calendar failure must be disclosed rather than silently showing stale dates.');


function parseCsvLine(line) {
  const values = []; let value = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && quoted && line[i + 1] === '"') { value += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { values.push(value); value = ''; }
    else value += ch;
  }
  values.push(value);
  assert.equal(quoted, false, 'CSV row must not contain an unclosed quoted field.');
  return values;
}

function captureArray(name) {
  const pattern = new RegExp('const ' + name + ' = (\\[[\\s\\S]*?\\]);');
  const match = html.match(pattern);
  assert.ok(match, 'Could not find ' + name + ' in index.html');
  return JSON.parse(match[1]);
}

const data = captureArray('data');
const pos = captureArray('POS');
const ll = captureArray('LL');

assert.equal(data.length, 9, 'The interface should show nine zones with 2025 observations.');
assert.equal(pos.length, data.length, 'POS marker count must match zone count.');
assert.equal(ll.length, data.length, 'Map coordinate count must match zone count.');
assert.ok(!data.some(row => row[0] === 'Newcomen Bridge'), 'Zero-observation Newcomen Bridge must not appear in the interface.');
assert.ok(data.every(row => Number.isFinite(row[2]) && Number.isFinite(row[3]) && Number.isFinite(row[8]) && Number.isFinite(row[9])), 'Primary and strict footfall measures and illustrative scores must be numeric.');

const sourceCsv = fs.readFileSync(path.join(__dirname, '..', 'data', 'cityside_zone_latest_year_2025_v2.csv'), 'utf8').trim().split(/\r?\n/);
const sourceHeader = parseCsvLine(sourceCsv[0]);
const sourceRows = new Map(sourceCsv.slice(1).map(line => {
  const values = parseCsvLine(line);
  return [values[sourceHeader.indexOf('zone_name')], values];
}));
assert.equal(sourceRows.size, 10, 'Source CSV should retain all ten audit zones.');
for (const row of data) {
  const source = sourceRows.get(row[0]);
  assert.ok(source, 'Displayed zone must exist in the source CSV: ' + row[0]);
  const close = (actual, column) => Math.abs(Number(actual) - Number(source[sourceHeader.indexOf(column)])) < 0.02;
  assert.ok(close(row[2], 'mean_daily_counter_reading'), row[0] + ': primary index must match source CSV.');
  assert.ok(close(row[8], 'strict_mean_daily_counter_reading'), row[0] + ': strict index must match source CSV.');
  assert.equal(row[9], Number(source[sourceHeader.indexOf('strict_days_with_observations')]), row[0] + ': strict observed days must match source CSV.');
  assert.equal(row[6], Number(source[sourceHeader.indexOf('days_with_observations')]), row[0] + ': primary observed days must match source CSV.');
  assert.ok(close(row[7], 'mean_zone_coverage_pct'), row[0] + ': mean counter coverage must match source CSV.');
}
const audit = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'cityside_local_date_aggregation_audit_v2.json'), 'utf8'));
assert.equal(audit.corrected_duplicate_zone_local_date_keys, 0, 'Corrected local-date output must have no duplicate zone/date keys.');
assert.equal(audit.corrected_daily_summary_rows, 25110, 'Corrected local-date output row count must match audit.');
assert.equal(audit.observed_days_2025['Newcomen Bridge'], 0, 'Newcomen Bridge should remain in audit with zero observations.');
assert.equal(audit.observed_days_2025['Baggot Street Corridor'], 179, 'Baggot partial coverage must remain explicit.');
assert.ok(html.includes('2025 mean daily counter readings'), 'Location table must label the metric as daily, not hourly.');
assert.ok(html.includes('Strict sensitivity index · 70% counter coverage'), 'Zone detail must expose strict coverage sensitivity.');
assert.ok(html.includes('Strict vs primary index'), 'Zone detail must show the strict-to-primary sensitivity comparison.');
assert.ok(html.includes('not a measure of growth or a business opportunity score'), 'Sensitivity comparison must explain its interpretation.');
assert.ok(html.includes('Sample · live feed unavailable'), 'Weather fallback must be visibly labelled.');
assert.equal(new Set([...html.matchAll(/\\bid="([^"]+)"/g)].map(m => m[1])).size, [...html.matchAll(/\\bid="([^"]+)"/g)].length, 'Static HTML ids must be unique.');
const staticIds = new Set([...html.matchAll(/\\bid="([^"]+)"/g)].map(m => m[1]));
const unresolvedIds = [...new Set([...html.matchAll(/\\$\\('([^']+)'\\)/g)].map(m => m[1]).filter(id => !staticIds.has(id) && !['dScore','dBar','cfill','cl','cc','chit','tip'].includes(id)))];
assert.deepEqual(unresolvedIds, [], 'Every static getElementById reference must resolve.');
assert.ok(html.includes('id="budget" type="number" min="0" step="50" value="1500"'), 'HTML fallback budget must match the documented 1500 EUR demo default.');
assert.ok(html.includes("if (!window.L) { $('mapfail').hidden = false; return; }"), 'Map must degrade gracefully when Leaflet is unavailable.');
assert.ok(html.includes('Map initialisation failed; keeping the rest of the dashboard available.'), 'Map runtime errors must not stop the rest of the dashboard.');
assert.ok(html.includes("if (!map || !TILES[k]) return;"), 'Unknown map styles must be ignored safely.');
assert.ok(html.includes("https://tile.openstreetmap.org/{z}/{x}/{y}.png"), 'Night basemap must use the keyless OpenStreetMap tile endpoint.');
assert.ok(html.includes("World_Street_Map/MapServer/tile/{z}/{y}/{x}"), 'Street basemap must use the Esri public street tile endpoint.');
assert.ok(html.includes("World_Imagery/MapServer/tile/{z}/{y}/{x}"), 'Satellite basemap must use the Esri imagery tile endpoint.');
assert.ok(!html.includes('basemaps.cartocdn.com'), 'Removed Carto endpoints must not regress into the map.');
assert.ok(html.includes('cityside-night-tiles'), 'Night tile styling must be present.');
assert.ok(html.includes('DCC / Eco-Counter location GeoJSON'), 'API register must disclose the official DCC counter-location source.');
assert.ok(html.includes('OFFICIAL GEOJSON LOADING'), 'DCC location metadata must expose its live retrieval state.');
assert.ok(html.includes('DCC_GEOJSON_URL'), 'The official DCC GeoJSON endpoint must be wired into the application.');
const locationsPath = html.match(/const DCC_GEOJSON_URL = '\.\/(data\/[\w-]+\.geojson)'/)[1];
const locations = JSON.parse(fs.readFileSync(path.join(__dirname, '..', locationsPath), 'utf8'));
assert.equal(locations.type, 'FeatureCollection');
assert.ok(locations.features.length > 0);
for (const feature of locations.features) {
  assert.equal(feature.geometry.type, 'Point');
  const [longitude, latitude] = feature.geometry.coordinates;
  assert.ok(Number.isFinite(longitude) && Math.abs(longitude) <= 180);
  assert.ok(Number.isFinite(latitude) && Math.abs(latitude) <= 90);
  assert.ok(Object.hasOwn(feature.properties, 'Bike_Counter_Locations'));
  assert.ok(Object.hasOwn(feature.properties, 'User_Type'));
}
assert.ok(html.includes("geo.type !== 'FeatureCollection'"), 'DCC GeoJSON response must be schema-validated.');
assert.ok(html.includes('metadata snapshot 11 Mar 2025'), 'DCC location metadata snapshot date must be disclosed.');
assert.ok(html.includes('Live count endpoint is a separate authenticated Eco-Visio API'), 'Public location metadata must not be confused with authenticated live count data.');
assert.ok(html.includes("data-mapmode=\"dcc\""), 'A dedicated DCC counter map layer control must exist.');
assert.ok(html.includes('Official DCC counter metadata unavailable in this browser'), 'DCC GeoJSON fetch failure must be disclosed without crashing the dashboard.');
assert.ok(html.includes('keyless forecast API'), 'Open-Meteo live API state must be explicit.');
assert.ok(html.includes('Retailer systems / Google Sheets:'), 'Business-system integration state must be explicit.');
assert.ok(!html.includes('carto.com/attributions'), 'Removed Carto basemap attribution must not remain in the footer.');
assert.ok(html.includes('Weather response failed structure, timestamp or value validation.'), 'Weather payload must be validated before rendering.');
assert.ok(html.includes('requestId === wxRequestId'), 'Stale weather requests must not overwrite newer results.');
assert.ok(html.includes('Weather rendering failed; reverting to the labelled sample state.'), 'Unexpected weather rendering errors must fall back without breaking the dashboard.');
assert.ok(html.includes('if (controller) controller.abort(); }, 12000'), 'Weather requests must have a bounded timeout with an AbortController fallback.');
assert.ok(html.includes("typeof AbortController === 'function'"), 'Weather refresh must tolerate browsers without AbortController.');
assert.ok(html.includes("if ('IntersectionObserver' in window) new IntersectionObserver"), 'Hero animation must not crash when IntersectionObserver is unavailable.');
assert.ok(html.includes("typeof matchMedia === 'function'"), 'Reduced-motion detection must tolerate missing matchMedia.');
assert.equal((html.match(/\$\('refresh'\)\.addEventListener\('click'/g) || []).length, 1, 'Weather refresh must have one click handler.');


const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(match => !/\bsrc\s*=/.test(match[1]));
assert.ok(inlineScripts.length >= 2, 'Expected inline application scripts.');
inlineScripts.forEach((match, index) => new vm.Script(match[2], { filename: 'index-inline-' + index + '.js' }));

const start = html.indexOf('function calc(');
const end = html.indexOf('\nfunction renderAlloc()', start);
assert.ok(start >= 0 && end > start, 'Could not isolate allocation function.');
const sandbox = { data };
vm.runInNewContext(html.slice(start, end) + '; this.calc = calc;', sandbox);
const calc = sandbox.calc;

const cases = [
  { name: 'baseline', args: [3, 1500, 60, 300, 1, '', 'none'], count: 3, first: 'North Retail Core' },
  { name: 'two teams / 600 euro', args: [2, 600, 60, 300, 1, '', 'none'], count: 2, first: 'North Retail Core' },
  { name: 'budget below one activation', args: [3, 250, 60, 300, 1, '', 'none'], count: 0 },
  { name: 'exclude top zone', args: [1, 1500, 60, 300, 1, 'North Retail Core', 'none'], count: 1, first: 'West Retail Core' },
  { name: 'manual weather review', args: [3, 1500, 60, 300, 1, '', 'manual'], count: 0, status: 'HOLD · WEATHER REVIEW' },
  { name: 'two teams per zone maximum', args: [3, 1500, 60, 300, 2, '', 'none'], count: 3, first: 'North Retail Core' },
  { name: 'minimum score threshold', args: [6, 3000, 70, 300, 1, '', 'none'], count: 5 },
  { name: 'zero capacity', args: [0, 1500, 60, 300, 1, '', 'none'], count: 0 },
  { name: 'zero-cost activation', args: [3, 0, 60, 0, 1, '', 'none'], count: 3 },
  { name: 'partial budget', args: [3, 599, 60, 300, 1, '', 'none'], count: 1 },
  { name: 'exclude all eligible zones', args: [3, 1500, 60, 300, 1, 'North Retail Core, West Retail Core, Central Liffey & College Green, Grafton & South Retail Core, Baggot Street Corridor, Grand Canal Street, North Wall Quay & Samuel Beckett Bridge', 'none'], count: 0 },
  { name: 'threshold above score range', args: [3, 1500, 101, 300, 1, '', 'none'], count: 0 },
  { name: 'negative capacity and budget', args: [-2, -500, 60, 300, 1, '', 'none'], count: 0 }
];

for (const test of cases) {
  const rows = calc(...test.args);
  const assigned = rows.filter(row => row.assigned > 0);
  assert.equal(assigned.reduce((sum, row) => sum + row.assigned, 0), test.count, test.name + ': allocation count');
  assert.ok(assigned.reduce((sum, row) => sum + row.assigned * Math.max(0, Number(test.args[3]) || 0), 0) <= Math.max(0, Number(test.args[1]) || 0), test.name + ': budget limit after input normalisation');
  assert.ok(assigned.every(row => row.assigned <= Math.max(1, Math.floor(Number(test.args[4]) || 1))), test.name + ': per-zone team cap');
  assert.ok(assigned.every(row => row.assigned <= test.args[0]), test.name + ': total capacity cap');
  if (test.first) assert.equal(assigned[0].name, test.first, test.name + ': priority order');
  if (test.status) assert.ok(rows.filter(row => row.eligible).every(row => row.status === test.status), test.name + ': hold status');
}

assert.equal((html.match(/\$\('save'\)\.addEventListener\('click'/g) || []).length, 1, 'Save button must have one click handler.');
assert.equal((html.match(/\$\('apply'\)\.addEventListener\('click'/g) || []).length, 1, 'Apply button must have one click handler.');
assert.ok(html.includes('AbortController'), 'Weather fetch must have a timeout/failure path.');
assert.ok(html.includes('loadWeather().then'), 'Refresh control must refresh the weather feed.');

console.log('Cityside regression checks passed: ' + cases.length + ' allocation scenarios, nine-zone integrity, map alignment, public-holiday calendar, and interaction guards.');
