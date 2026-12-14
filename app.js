const $ = (id) => document.getElementById(id),
  STORE = 'dustins-trucking-v2';
const state = {
  route: null,
  routeChoices: [],
  preferredRouteIndex: 0,
  map: null,
  layer: null,
  markers: [],
  selectedRoad: null,
  roadNetworkLayer: null,
  roadQueryTimer: null,
  roadQueryBusy: false,
  roadLastBounds: '',
  roadDataCache: new Map(),
  mapWeatherCache: new Map(),
  stateBoundaryLayer: null,
  stateOverlayLayer: null,
  stateFeatures: [],
  selectedState: null,
  stateDataCache: new Map(),
  incidentKey: '',
  incidentKeys: {},
  settings: { wind: 25, unit: 'fahrenheit', speed: 55 },
  truck: { length: '', height: '', weight: '' },
  wake: null,
};
const codes = {
  0: 'Clear sky',
  1: 'Mostly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Freezing fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  56: 'Freezing drizzle',
  57: 'Freezing drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Freezing rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Rain showers',
  81: 'Rain showers',
  82: 'Heavy showers',
  85: 'Snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorms',
  96: 'Thunderstorms / hail',
  99: 'Severe thunderstorms',
};
const roads = {
  Hawaii: ['Hawaii DOT roadwork', 'https://hidot.hawaii.gov/highways/roadwork/'],
  Alabama: ['ALDOT', 'https://algotraffic.com/'],
  Alaska: ['Alaska 511', 'https://511.alaska.gov/'],
  Arizona: ['AZ511', 'https://az511.gov/'],
  Arkansas: ['IDrive Arkansas', 'https://www.idrivearkansas.com/'],
  California: ['Caltrans QuickMap', 'https://quickmap.dot.ca.gov/'],
  Colorado: ['COtrip', 'https://www.cotrip.org/'],
  Connecticut: ['CTroads', 'https://ctroads.org/'],
  Delaware: ['DelDOT', 'https://deldot.gov/'],
  Florida: ['FL511', 'https://fl511.com/'],
  Georgia: ['Georgia 511', 'https://511ga.org/'],
  Idaho: ['Idaho 511', 'https://511.idaho.gov/'],
  Illinois: ['Getting Around Illinois', 'https://www.gettingaroundillinois.com/'],
  Indiana: ['INDOT TrafficWise', 'https://511in.org/'],
  Iowa: ['511 Iowa', 'https://511ia.org/'],
  Kansas: ['KanDrive', 'https://www.kandrive.gov/'],
  Kentucky: ['GoKY', 'https://goky.ky.gov/'],
  Louisiana: ['511 Louisiana', 'https://www.511la.org/'],
  Maine: ['New England 511', 'https://newengland511.org/'],
  Maryland: ['CHART', 'https://chart.maryland.gov/'],
  Massachusetts: ['Mass511', 'https://mass511.com/'],
  Michigan: ['Mi Drive', 'https://mdotjboss.state.mi.us/MiDrive/'],
  Minnesota: ['511 Minnesota', 'https://511mn.org/'],
  Mississippi: ['MDOT Traffic', 'https://mdottraffic.com/'],
  Missouri: ['MoDOT Traveler Map', 'https://traveler.modot.org/map/'],
  Montana: ['511 Montana', 'https://511mt.net/'],
  Nebraska: ['511 Nebraska', 'https://www.511.nebraska.gov/'],
  Nevada: ['NV Roads', 'https://nvroads.com/'],
  'New Hampshire': ['New England 511', 'https://newengland511.org/'],
  'New Jersey': ['511NJ', 'https://www.511nj.org/'],
  'New Mexico': ['NMRoads', 'https://nmroads.com/'],
  'New York': ['511NY', 'https://511ny.org/'],
  'North Carolina': ['DriveNC', 'https://drivenc.gov/'],
  'North Dakota': ['ND Roads', 'https://travel.dot.nd.gov/'],
  Ohio: ['OHGO', 'https://ohgo.com/'],
  Oklahoma: ['Drive Oklahoma', 'https://www.oktraffic.org/'],
  Oregon: ['TripCheck', 'https://tripcheck.com/'],
  Pennsylvania: ['511PA', 'https://www.511pa.com/'],
  'Rhode Island': ['RIDOT', 'https://www.dot.ri.gov/travel/'],
  'South Carolina': ['511 SC', 'https://www.511sc.org/'],
  'South Dakota': ['SD 511', 'https://sd511.org/'],
  Tennessee: ['SmartWay', 'https://smartway.tn.gov/'],
  Texas: ['DriveTexas', 'https://drivetexas.org/'],
  Utah: ['UDOT Traffic', 'https://udottraffic.utah.gov/'],
  Vermont: ['New England 511', 'https://newengland511.org/'],
  Virginia: ['511 Virginia', 'https://511.vdot.virginia.gov/'],
  Washington: ['WSDOT Travel', 'https://wsdot.com/Travel/Real-time/Map/'],
  'West Virginia': ['WV 511', 'https://wv511.org/'],
  Wisconsin: ['511 Wisconsin', 'https://511wi.gov/'],
  Wyoming: ['WYDOT 511', 'https://wyoroad.info/'],
};
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const mph = (n) => Math.round((n || 0) * 0.621371),
  temp = (n) => (state.settings.unit === 'fahrenheit' ? Math.round((n * 9) / 5 + 32) : Math.round(n)),
  label = (c) => codes[c] || 'Variable conditions';
function toast(t) {
  let e = $('toast');
  e.textContent = t;
  e.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => e.classList.remove('show'), 3000);
}
function msg(t) {
  $('route-message').textContent = t;
}
function prefs() {
  try {
    let p = JSON.parse(localStorage.getItem(STORE) || '{}');
    state.settings = { ...state.settings, ...p.settings };
    state.truck = { ...state.truck, ...p.truck };
    state.incidentKeys = p.incidentKeys || {};
    if (p.incidentKey && !state.incidentKeys.ID) state.incidentKeys.ID = p.incidentKey;
    state.incidentKey = state.incidentKeys.ID || '';
  } catch {}
  $('wind-threshold').value = state.settings.wind;
  $('temp-unit').value = state.settings.unit;
  $('planning-speed').value = state.settings.speed;
  truckView();
}
function savePrefs() {
  try {
    localStorage.setItem(
      STORE,
      JSON.stringify({
        settings: state.settings,
        truck: state.truck,
        incidentKey: state.incidentKey,
        incidentKeys: state.incidentKeys,
        savedRoutes: saved(),
      }),
    );
  } catch {
    toast('Device storage unavailable.');
  }
}
function saved() {
  try {
    return JSON.parse(localStorage.getItem(STORE) || '{}').savedRoutes || [];
  } catch {
    return [];
  }
}
function savedView() {
  let a = saved();
  $('saved-routes').hidden = !a.length;
  $('saved-route-list').innerHTML = a
    .map(
      (x, i) =>
        '<button class="saved-trip" type="button" data-trip="' +
        i +
        '"><span>↗</span><span><strong>' +
        esc(x.a.name.split(',')[0]) +
        ' → ' +
        esc(x.b.name.split(',')[0]) +
        '</strong><small>' +
        new Date(x.date).toLocaleDateString() +
        '</small></span><b>LOAD</b></button>',
    )
    .join('');
  document.querySelectorAll('[data-trip]').forEach(
    (b) =>
      (b.onclick = () => {
        let x = saved()[+b.dataset.trip];
        $('origin-input').value = x.a.name;
        $('destination-input').value = x.b.name;
        if (window.dustinRoadFocus?.showSaved) window.dustinRoadFocus.showSaved(x);
        else if (navigator.onLine) $('route-form').requestSubmit();
      }),
  );
}
function truckView() {
  let a = [];
  if (state.truck.length) a.push(state.truck.length + ' ft long');
  if (state.truck.height) a.push(state.truck.height + ' ft high');
  if (state.truck.weight) a.push(Number(state.truck.weight).toLocaleString() + ' lb GVW');
  $('truck-summary').textContent = a.join(' · ') || 'Truck profile not set';
}
// Share concurrent lookups; cache only stable place searches, never live weather or alerts.
const pendingJson = new Map(),
  placeJson = new Map();
function requestJson(url, timeout = 14000, headers = { Accept: 'application/json' }, signal) {
  const key = url + JSON.stringify(headers),
    isPlace = /^https:\/\/(photon\.komoot\.io|geocoding-api\.open-meteo\.com)\//.test(url);
  const cached = placeJson.get(key);
  if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  if (isPlace && cached && Date.now() - cached.time < 300000) return Promise.resolve(cached.data);
  if (!signal && pendingJson.has(key)) return pendingJson.get(key);
  const controller = new AbortController(),
    abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, timeout);
  const task = (async () => {
    try {
      const r = await fetch(url, { signal: controller.signal, headers });
      if (!r.ok) throw Error('Service returned ' + r.status);
      const data = await r.json();
      if (isPlace) {
        placeJson.set(key, { data, time: Date.now() });
        if (placeJson.size > 80) placeJson.delete(placeJson.keys().next().value);
      }
      return data;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (!signal) pendingJson.delete(key);
    }
  })();
  if (!signal) pendingJson.set(key, task);
  return task;
}
function normalizePlace(p) {
  const a = p.address || {};
  return {
    lat: Number(p.latitude ?? p.lat),
    lon: Number(p.longitude ?? p.lon),
    name:
      p.name ||
      p.display_name ||
      [p.city || a.city || a.town || a.village || a.postcode, p.admin1 || a.state, p.country || a.country]
        .filter(Boolean)
        .join(', '),
    region: p.admin1 || a.state || '',
  };
}
const selectedPlaces = new Map(),
  suggestions = new Map();
function rememberPlace(id, place) {
  $(id).value = place.name;
  selectedPlaces.set(id, place);
}
function coordinatePlace(q) {
  const pair = q.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!pair || Math.abs(+pair[1]) > 90 || Math.abs(+pair[2]) > 180) return null;
  return { lat: +pair[1], lon: +pair[2], name: q, region: '' };
}
async function resolvePlace(id, q) {
  const selected = selectedPlaces.get(id);
  if (selected?.name === q) return selected;
  return suggestions.get(q) || coordinatePlace(q) || geo(q);
}
async function searchPlaces(q) {
  q = q.trim();
  if (q.length < 2) return [];
  const coordinates = coordinatePlace(q);
  if (coordinates) return [coordinates];
  let rows = await Atlas.find(q);
  if (!rows.length && navigator.onLine) {
    try {
      const j = await requestJson(
        'https://photon.komoot.io/api/?' +
          new URLSearchParams({ q, limit: 8, lang: 'en', countrycode: 'us' }),
        5500,
      );
      rows = (j.features || [])
        .map((f) => {
          const p = f.properties || {},
            c = f.geometry?.coordinates || [];
          return {
            lat: c[1],
            lon: c[0],
            name:
              [p.name, [p.housenumber, p.street].filter(Boolean).join(' '), p.city, p.state]
                .filter((v, i, a) => v && a.indexOf(v) === i)
                .join(', ') || q,
            region: p.state || '',
          };
        })
        .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
    } catch {}
    if (!rows.length)
      try {
        const j = await requestJson(
          'https://geocoding-api.open-meteo.com/v1/search?' +
            new URLSearchParams({ name: q, count: 8, language: 'en', format: 'json', countryCode: 'US' }),
          5500,
        );
        rows = (j.results || []).map((p) => ({
          ...normalizePlace(p),
          name: [p.name, p.admin1].filter(Boolean).join(', '),
        }));
      } catch {}
  }
  for (const row of rows) {
    suggestions.set(row.name, row);
    if (suggestions.size > 80) suggestions.delete(suggestions.keys().next().value);
  }
  return rows;
}
async function geo(q) {
  const rows = await searchPlaces(q);
  if (!rows.length)
    throw Error("Couldn't find that place. Try a city and state (for example, Boise, Idaho) or a ZIP code.");
  const norm = q.toLowerCase();
  return (
    rows.find((p) => p.name.toLowerCase() === norm) ||
    rows.find((p) => p.name.toLowerCase().startsWith(norm)) ||
    rows[0]
  );
}
async function reverse(lat, lon, signal) {
  try {
    const j = await requestJson(
      'https://photon.komoot.io/reverse?' +
        new URLSearchParams({ lat: String(lat), lon: String(lon), lang: 'en' }),
      9000,
      { Accept: 'application/json' },
      signal,
    );
    const p = j.features?.[0];
    if (p)
      return normalizePlace({
        ...p.properties,
        admin1: p.properties?.state || p.properties?.region || '',
        latitude: lat,
        longitude: lon,
      });
  } catch {}
  return { lat, lon, name: 'Current location', region: '' };
}

async function wx(p) {
  let q = {
    latitude: p.lat,
    longitude: p.lon,
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,showers,snowfall,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility',
    hourly:
      'temperature_2m,precipitation_probability,precipitation,snowfall,weather_code,wind_speed_10m,wind_gusts_10m,visibility',
    forecast_days: 16,
    timezone: 'auto',
    wind_speed_unit: 'kmh',
  };
  let r = await fetch('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams(q));
  if (!r.ok) throw Error('Weather service unavailable.');
  return r.json();
}
async function getRoutes(a, b, signal) {
  const endpoints = [
    'https://router.project-osrm.org/route/v1/driving/',
    'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
  ];
  let last;
  for (const base of endpoints) {
    signal?.throwIfAborted();
    try {
      const u =
        base +
        a.lon +
        ',' +
        a.lat +
        ';' +
        b.lon +
        ',' +
        b.lat +
        '?alternatives=3&overview=full&geometries=geojson&steps=false';
      const j = await requestJson(u, 10500, undefined, signal);
      if (j.code === 'Ok' && j.routes?.length) return j.routes;
      last = j.message || j.code || 'No route returned';
    } catch (e) {
      last = e.message;
    }
  }
  throw Error(
    "Couldn't get a driving route from the routing services. Check your connection and try again. " +
      (last || ''),
  );
}

const forecast = Trip.at;
function assess(c) {
  if (!Trip.complete(c))
    return { level: 'NO DATA', cls: 'unknown', text: 'Some forecast values are unavailable.' };
  let w = mph(c.wind_speed_10m),
    g = mph(c.wind_gusts_10m),
    v = c.visibility / 1609.34,
    k = c.weather_code;
  if (g >= 45 || w >= 40 || [56, 57, 66, 67, 75, 86, 95, 96, 99].includes(k) || v < 0.5)
    return {
      level: 'HIGH RISK',
      cls: 'danger',
      text: 'Severe weather indicators. Check official advisories and consider delaying or changing plans.',
    };
  if (
    g >= state.settings.wind ||
    w >= state.settings.wind ||
    v < 2 ||
    [61, 63, 65, 71, 73, 80, 81, 82, 85].includes(k) ||
    c.precipitation > 1
  )
    return {
      level: 'USE CAUTION',
      cls: 'caution',
      text: 'Weather may affect handling or visibility. Reduce speed and reassess conditions.',
    };
  return {
    level: 'LOWER RISK',
    cls: '',
    text: 'No major weather risk indicators detected in this forecast. Conditions can change.',
  };
}
function current(data, place) {
  let c = data.current;
  $('current-temp').innerHTML = temp(c.temperature_2m) + '<sup>°</sup>';
  $('current-condition').textContent = label(c.weather_code);
  $('weather-symbol').textContent =
    c.weather_code === 0
      ? '☀'
      : c.weather_code >= 71 && c.weather_code <= 86
        ? '❄'
        : c.weather_code >= 95
          ? 'ϟ'
          : c.weather_code >= 51
            ? '☂'
            : '◐';
  $('weather-location').textContent = place.toUpperCase();
  $('current-wind').textContent = mph(c.wind_speed_10m) + ' mph';
  $('current-gust').textContent = mph(c.wind_gusts_10m) + ' mph';
  $('current-visibility').textContent = (c.visibility / 1609.34).toFixed(1) + ' mi';
}

async function elevation(points, signal) {
  try {
    const q = new URLSearchParams({
      latitude: points.map((p) => p.lat.toFixed(5)),
      longitude: points.map((p) => p.lon.toFixed(5)),
    });
    const j = await requestJson('https://api.open-meteo.com/v1/elevation?' + q, 9500, undefined, signal);
    return Array.isArray(j.elevation) ? j.elevation : [j.elevation];
  } catch {
    return [];
  }
}
function elevationView(points, vals) {
  if (!vals.some(Number.isFinite)) {
    $('elevation-summary').textContent = 'Terrain samples unavailable.';
    return;
  }
  let high = points.map((p, i) => ({ ...p, e: vals[i] })).filter((p) => Number.isFinite(p.e) && p.e >= 1500);
  $('elevation-summary').innerHTML = high.length
    ? high
        .map(
          (p) =>
            '<div class="elevation-item"><span><strong>' +
            esc(p.name) +
            '</strong><small>' +
            Math.round(p.distanceKm * 0.621371) +
            ' mi from start</small></span><b>' +
            Math.round(p.e * 3.28084).toLocaleString() +
            ' ft</b></div>',
        )
        .join('')
    : '<div class="elevation-empty">No high-elevation sample detected. This is not a mountain-pass clearance check.</div>';
}

function alertsView(a) {
  $('alerts-count').textContent = a.length ? a.length + ' ACTIVE' : '0 ACTIVE';
  $('alerts-title').textContent = a.length ? 'Active alerts near route' : 'No active alerts returned';
  $('alerts-list').innerHTML = a.length
    ? a
        .slice(0, 12)
        .map(
          (x) =>
            '<a class="alert-item ' +
            (['Extreme', 'Severe'].includes(x.severity) ? 'alert-danger' : '') +
            '" href="' +
            esc(x.web || 'https://www.weather.gov/alerts') +
            '" target="_blank" rel="noopener"><span class="alert-severity">' +
            esc(x.severity || 'ALERT') +
            '</span><span><strong>' +
            esc(x.event || 'Weather alert') +
            '</strong><small>' +
            esc(x.headline || x.areaDesc || x.pointName) +
            '</small></span><b>↗</b></a>',
        )
        .join('')
    : '<p class="muted">No active NWS alerts returned for sampled points. This does not guarantee safe conditions.</p>';
}
function stateFor(r) {
  return Object.keys(roads).find((s) => r === s || r?.startsWith(s + ' ')) || null;
}
function roadView(points) {
  let found = new Map();
  points.forEach((p) => {
    let s = stateFor(p.region);
    if (s) found.set(s, roads[s]);
  });
  $('road-links').innerHTML = [...found]
    .map(
      ([s, v]) =>
        '<a class="road-link" href="' +
        v[1] +
        '" target="_blank" rel="noopener"><span><strong>' +
        esc(v[0]) +
        '</strong><small>' +
        esc(s) +
        '</small></span><b>↗</b></a>',
    )
    .join('');
}
function routeOptionsView() {
  const el = $('route-options');
  if (!el) return;
  const choices = state.routeChoices || [];
  el.innerHTML =
    choices.length > 1
      ? choices
          .map(
            (r, i) =>
              '<button type="button" class="route-choice ' +
              (i === state.preferredRouteIndex ? 'active' : '') +
              '" data-route-choice="' +
              i +
              '"><strong>' +
              (i === 0 ? 'ROUTE 1 · BASELINE' : 'ROUTE ' + (i + 1)) +
              '</strong><small>' +
              Math.round(r.distance / 1609.34).toLocaleString() +
              ' mi · ' +
              Math.round(r.duration / 60) +
              ' min</small></button>',
          )
          .join('')
      : '<span class="route-choice-note">Showing the available route. Alternatives depend on routing data coverage.</span>';
  el.querySelectorAll('[data-route-choice]').forEach(
    (b) =>
      (b.onclick = () => {
        const index = +b.dataset.routeChoice;
        if (window.dustinRoadFocus?.previewAlternative) window.dustinRoadFocus.previewAlternative(index);
        else {
          state.preferredRouteIndex = index;
          $('route-form').requestSubmit();
        }
      }),
  );
}

const stateAbbreviations = {
  Alabama: 'AL',
  Alaska: 'AK',
  Arizona: 'AZ',
  Arkansas: 'AR',
  California: 'CA',
  Colorado: 'CO',
  Connecticut: 'CT',
  Delaware: 'DE',
  Florida: 'FL',
  Georgia: 'GA',
  Hawaii: 'HI',
  Idaho: 'ID',
  Illinois: 'IL',
  Indiana: 'IN',
  Iowa: 'IA',
  Kansas: 'KS',
  Kentucky: 'KY',
  Louisiana: 'LA',
  Maine: 'ME',
  Maryland: 'MD',
  Massachusetts: 'MA',
  Michigan: 'MI',
  Minnesota: 'MN',
  Mississippi: 'MS',
  Missouri: 'MO',
  Montana: 'MT',
  Nebraska: 'NE',
  Nevada: 'NV',
  'New Hampshire': 'NH',
  'New Jersey': 'NJ',
  'New Mexico': 'NM',
  'New York': 'NY',
  'North Carolina': 'NC',
  'North Dakota': 'ND',
  Ohio: 'OH',
  Oklahoma: 'OK',
  Oregon: 'OR',
  Pennsylvania: 'PA',
  'Rhode Island': 'RI',
  'South Carolina': 'SC',
  'South Dakota': 'SD',
  Tennessee: 'TN',
  Texas: 'TX',
  Utah: 'UT',
  Vermont: 'VT',
  Virginia: 'VA',
  Washington: 'WA',
  'West Virginia': 'WV',
  Wisconsin: 'WI',
  Wyoming: 'WY',
};
function initialMapView() {
  try {
    const v = JSON.parse(localStorage.getItem('dustins-map-last-view-v1'));
    if (
      v &&
      Number.isFinite(v.lat) &&
      Math.abs(v.lat) <= 85 &&
      Number.isFinite(v.lon) &&
      Math.abs(v.lon) <= 180 &&
      v.zoom >= 3 &&
      v.zoom <= 18
    )
      return v;
  } catch {}
  return Atlas.view();
}
function mapInit() {
  if (!window.L) return false;
  if (state.map) return true;
  state.map = window.L.map('route-map', {
    zoomControl: true,
    scrollWheelZoom: true,
    tap: true,
    preferCanvas: true,
    updateWhenZooming: false,
    zoomSnap: 0.25,
    zoomDelta: 1,
    minZoom: 3,
    maxZoom: 18,
    zoomAnimation: false,
  }).setView([initialMapView().lat, initialMapView().lon], initialMapView().zoom);
  state.baseMapLayer = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    minZoom: 9,
    maxZoom: 19,
    maxNativeZoom: 19,
    keepBuffer: 2,
    updateWhenIdle: true,
    className: 'truck-map-tiles',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(state.map);
  state.stateBoundaryLayer = window.L.geoJSON(null, {
    interactive: false,
    style: () => ({ color: '#869bab', dashArray: '4 3', weight: 1.05, opacity: 0.55, fillOpacity: 0 }),
    onEachFeature: (feature, layer) => {
      const name = feature.properties?.name;
      if (!stateAbbreviations[name]) return;
      layer.bindTooltip(name, { sticky: true, direction: 'auto' });
      layer.on('click', () => selectState(name));
    },
  }).addTo(state.map);
  state.roadNetworkLayer = window.L.layerGroup().addTo(state.map);
  state.stateOverlayLayer = window.L.layerGroup().addTo(state.map);
  state.map.on('moveend zoomend', scheduleRoadNetworkLoad);
  state.map.on('click', (event) => {
    if (event.originalEvent?.target?.closest?.('.leaflet-interactive')) return;
    window.dustinRoadFocus?.inspect(event.latlng);
  });
  setTimeout(() => {
    state.map?.invalidateSize(true);
    scheduleRoadNetworkLoad();
  }, 350);
  loadStateBoundaries().then(() => Atlas.mount(state.map, state.baseMapLayer));
  return true;
}
async function loadStateBoundaries() {
  try {
    const data = await requestJson('./data/states.json', 18000);
    const features = (data.features || []).filter((f) => stateAbbreviations[f.properties?.name]);
    if (features.length < 48) throw Error('State boundary file was incomplete');
    state.stateFeatures = features;
    state.stateBoundaryLayer.addData({ type: 'FeatureCollection', features });
    state.stateBoundaryLayer.eachLayer((l) => (l.feature.bounds = l.getBounds()));
    const select = $('state-select');
    select.innerHTML =
      '<option value="">Choose a state…</option>' +
      features
        .map((f) => '<option value="' + esc(f.properties.name) + '">' + esc(f.properties.name) + '</option>')
        .sort((a, b) => a.localeCompare(b))
        .join('');
    $('map-road-count').textContent = 'U.S. ROAD NETWORK · ZOOM IN FOR ROAD DETAILS';
    $('map-hint').textContent = 'PAN THE U.S. MAP · ZOOM IN FOR ROAD DETAILS · SELECT A STATE FOR CONDITIONS';
    $('map-hint').classList.add('visible');
    scheduleRoadNetworkLoad();
  } catch (error) {
    console.error('State boundary load failed:', error);
    $('map-road-count').textContent = 'STATE MAP UNAVAILABLE · USE STATE SELECTOR';
    $('map-hint').textContent = 'CHOOSE A STATE ABOVE';
    $('map-hint').classList.add('visible');
    $('state-select').innerHTML =
      '<option value="">Choose a state…</option>' +
      Object.keys(stateAbbreviations)
        .sort()
        .map((n) => '<option value="' + n + '">' + n + '</option>')
        .join('');
  }
}
function regionAt(p) {
  return (
    state.stateFeatures.find(
      (f) => (!f.bounds || f.bounds.contains([p.lat, p.lon])) && pointInState([p.lon, p.lat], f),
    )?.properties.name || ''
  );
}
function pointInRing(point, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0],
      yi = ring[i][1],
      xj = ring[j][0],
      yj = ring[j][1],
      cross =
        yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi || 1e-12) + xi;
    if (cross) inside = !inside;
  }
  return inside;
}
function pointInState(point, feature) {
  const g = feature.geometry;
  if (g.type === 'Polygon')
    return pointInRing(point, g.coordinates[0]) && !g.coordinates.slice(1).some((r) => pointInRing(point, r));
  if (g.type === 'MultiPolygon')
    return g.coordinates.some(
      (poly) => pointInRing(point, poly[0]) && !poly.slice(1).some((r) => pointInRing(point, r)),
    );
  return false;
}
function stateSamplePoints(feature) {
  const bounds = state.stateBoundaryLayer
    .getLayers()
    .find((l) => l.feature?.properties?.name === feature.properties.name)
    ?.getBounds();
  if (!bounds) return [];
  const alaska = feature.properties.name === 'Alaska',
    s = alaska ? 54 : bounds.getSouth(),
    w = alaska ? -168 : bounds.getWest(),
    n = bounds.getNorth(),
    e = alaska ? -130 : bounds.getEast(),
    pts = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 5; x++) {
      const p = [w + ((e - w) * (x + 0.5)) / 5, s + ((n - s) * (y + 0.5)) / 5];
      if (pointInState(p, feature)) pts.push({ lat: +p[1].toFixed(3), lon: +p[0].toFixed(3) });
    }
  return pts.length ? pts : [{ lat: (s + n) / 2, lon: (w + e) / 2 }];
}
async function stateWeatherSamples(feature) {
  const pts = stateSamplePoints(feature),
    selected = pts;
  const q = new URLSearchParams({
    latitude: selected.map((p) => p.lat).join(','),
    longitude: selected.map((p) => p.lon).join(','),
    current: 'temperature_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,visibility',
    wind_speed_unit: 'kmh',
    timezone: 'auto',
  });
  const raw = await requestJson('https://api.open-meteo.com/v1/forecast?' + q, 18000),
    rows = Array.isArray(raw) ? raw : [raw];
  return rows.map((r, i) => ({
    lat: selected[i].lat,
    lon: selected[i].lon,
    current: r.current || null,
    risk: r.current ? assess(r.current) : null,
  }));
}
function stateRoadQuery(name) {
  const safe = name.replace(/"/g, '');
  return (
    '[out:json][timeout:55];area["name"="' +
    safe +
    '"]["boundary"="administrative"]["admin_level"="4"]->.state;(way["highway"]["highway"!~"^(footway|path|cycleway|bridleway|steps|pedestrian|corridor|elevator|proposed|construction|raceway|bus_guideway)$"]["access"!~"^(private|no)$"]["motor_vehicle"!~"^(private|no)$"](area.state););out tags geom qt;'
  );
}
async function nativeStateWideIncidents(name, feature) {
  const config = native511[name];
  if (!config) return { supported: false, configured: false, events: [] };
  const key = state.incidentKeys[config.code] || (config.code === 'ID' ? state.incidentKey : '');
  if (!key) return { supported: true, configured: false, events: [], config };
  const data = await requestJson(
      config.base + '/api/v2/get/event?' + new URLSearchParams({ key, format: 'json' }),
      16000,
    ),
    rows = Array.isArray(data) ? data : data.Events || data.events || [];
  const events = rows.filter(
    (e) =>
      Number.isFinite(+e.Latitude) &&
      Number.isFinite(+e.Longitude) &&
      pointInState([+e.Longitude, +e.Latitude], feature),
  );
  return { supported: true, configured: true, config, events };
}
function nearestWeatherForRoad(way, samples) {
  const pts = way.geometry || [];
  if (!pts.length) return null;
  const p = pts[Math.floor(pts.length / 2)];
  return samples.reduce(
    (best, s) =>
      !best ||
      Math.hypot((s.lat - p.lat) * 1.1, (s.lon - p.lon) * Math.cos((p.lat * Math.PI) / 180)) <
        Math.hypot((best.lat - p.lat) * 1.1, (best.lon - p.lon) * Math.cos((p.lat * Math.PI) / 180))
        ? s
        : best,
    null,
  );
}
function stateAlertMarkup(alerts) {
  return alerts.length
    ? alerts
        .slice(0, 10)
        .map(
          (a) =>
            '<div class="road-event ' +
            (['Extreme', 'Severe'].includes(a.severity) ? 'road-event-danger' : '') +
            '"><strong>' +
            esc(a.event || 'Weather alert') +
            '</strong><small>' +
            esc(a.headline || a.areaDesc || 'Active NWS alert') +
            '</small><small>NWS · ' +
            esc(a.severity || 'Severity not stated') +
            '</small></div>',
        )
        .join('')
    : '<p class="muted">No active NWS alerts are currently listed for this state.</p>';
}
function stateIncidentMarkup(result) {
  if (result.summary)
    return (
      '<p class="muted">' +
      esc(result.summary) +
      '</p>' +
      result.events
        .slice(0, 16)
        .map(
          (e) =>
            '<div class="road-event"><strong>' +
            esc(e.RoadwayName || 'Road report') +
            '</strong><small>' +
            esc(e.Description || '') +
            '</small><small>' +
            esc(
              e.Cached
                ? (e.Stale ? 'STALE · ' : '') +
                    'Work-zone snapshot · ' +
                    new Date(e.RetrievedAt).toLocaleString()
                : 'Official 511 event',
            ) +
            '</small></div>',
        )
        .join('')
    );
  if (!result.supported)
    return '<p class="muted">A direct live 511 event feed is not integrated for this state yet. Use the official DOT/511 map for verified closures, crashes and work zones.</p>';
  if (!result.configured)
    return '<p class="muted">Add this state’s 511 developer key using MANAGE 511 KEYS to load its official statewide event feed.</p>';
  return result.events.length
    ? result.events
        .slice(0, 16)
        .map(
          (e) =>
            '<div class="road-event ' +
            (e.IsFullClosure ? 'road-event-danger' : '') +
            '"><strong>' +
            esc(e.EventType || 'Road event') +
            ' · ' +
            esc(e.RoadwayName || 'Road') +
            '</strong><small>' +
            esc(e.Description || e.Comment || e.EventSubType || 'Official 511 event') +
            '</small><small>' +
            esc(e.Severity || 'Severity not provided') +
            (e.IsFullClosure ? ' · FULL CLOSURE' : '') +
            '</small></div>',
        )
        .join('')
    : '<p class="muted">No geolocated events were returned by the configured 511 feed.</p>';
}
function clearRegion() {
  state.selectedState = null;
  $('state-select').value = '';
  $('state-overview').hidden = true;
  state.stateOverlayLayer?.clearLayers();
  state.stateBoundaryLayer?.setStyle({ color: '#869bab', weight: 1.05, opacity: 0.55, fillOpacity: 0 });
}
async function selectState(name) {
  const feature = state.stateFeatures.find((f) => f.properties.name === name);
  if (!feature) {
    if (!name) $('state-back').click();
    return;
  }
  state.selectedState = name;
  $('state-select').value = name;
  $('state-overview').hidden = false;
  $('road-inspector').hidden = true;
  $('state-overview-title').textContent = name + ' road conditions';
  $('state-overview-subtitle').textContent = 'Road map is ready · loading live weather and official alerts…';
  $('state-alerts').innerHTML = '<p class="muted">Loading National Weather Service alerts…</p>';
  $('state-incidents').innerHTML = '<p class="muted">Checking official road-event coverage…</p>';
  $('state-road-count').textContent = 'LOADING ROAD DETAIL';
  $('state-alert-count').textContent = '…';
  $('state-event-count').textContent = '…';
  $('map-road-count').textContent = name.toUpperCase() + ' · LOADING ROAD NETWORK…';
  state.stateOverlayLayer.clearLayers();
  state.roadNetworkLayer.clearLayers();
  state.roadLastBounds = '';
  const featureLayer = state.stateBoundaryLayer.getLayers().find((l) => l.feature?.properties?.name === name);
  if (featureLayer) {
    state.map.fitBounds(
      name === 'Alaska'
        ? [
            [54, -168],
            [72, -130],
          ]
        : featureLayer.getBounds(),
      { ...mapPadding(), maxZoom: 8 },
    );
    featureLayer.setStyle({ color: '#b8d7d2', weight: 2.5, fillColor: '#36504b', fillOpacity: 0.035 });
    state.stateBoundaryLayer.eachLayer((l) => {
      if (l !== featureLayer)
        l.setStyle({ color: '#526b69', weight: 1, fillColor: '#1d3030', fillOpacity: 0.055 });
    });
  }
  const dot = roads[name];
  $('state-dot-link').href = dot?.[1] || 'https://www.fhwa.dot.gov/trafficinfo/';
  const cached = state.stateDataCache.get(name),
    fresh = cached && Date.now() - cached.time < 300000;
  if (fresh) {
    renderStateData(name, cached.data);
    return;
  }
  const code = stateAbbreviations[name];
  const data = {
    checkedAt: Date.now(),
    weather: [],
    alerts: [],
    incidents: { configured: false, events: [] },
    pending: new Set(['weather', 'alerts', 'incidents']),
  };
  const revision = (state.stateRevision = (state.stateRevision || 0) + 1);
  async function update(key, task) {
    try {
      data[key] = await task;
    } catch (error) {
      data[{ alerts: 'alertError', weather: 'weatherError', incidents: 'incidentError' }[key]] =
        error.message || 'Unavailable';
    }
    data.pending.delete(key);
    if (state.selectedState === name && revision === state.stateRevision) renderStateData(name, data);
  }
  const fetchAlerts = async () => {
    const result = await requestJson('https://api.weather.gov/alerts/active?area=' + code, 11000, {
      Accept: 'application/geo+json',
    });
    if (!Array.isArray(result.features)) throw Error('Invalid alert feed');
    return result.features.map((x) => ({ ...x.properties, geometry: x.geometry }));
  };
  await Promise.all([
    update('weather', stateWeatherSamples(feature)),
    update('alerts', fetchAlerts()),
    update('incidents', stateWideIncidents(name, feature)),
  ]);
  if (revision !== state.stateRevision || data.alertError || data.weatherError || data.incidentError) return;
  state.stateDataCache.set(name, { time: Date.now(), data });
  if (state.stateDataCache.size > 8) state.stateDataCache.delete(state.stateDataCache.keys().next().value);
  renderStateData(name, data);
}
function renderStateData(name, data) {
  if (state.selectedState !== name) return;
  const L = window.L;
  state.stateOverlayLayer.clearLayers();
  let weatherPoints = 0;
  for (const alert of data.alerts || []) {
    if (!alert.geometry) continue;
    const severe = ['Extreme', 'Severe'].includes(alert.severity),
      color = severe ? '#ef746b' : '#e9b45e';
    const layer = L.geoJSON(
      { type: 'Feature', geometry: alert.geometry, properties: {} },
      {
        style: () => ({ color, weight: 2.4, opacity: 0.95, fillOpacity: 0.16, fillColor: color }),
        onEachFeature: (feature, shape) =>
          shape.bindPopup(
            '<strong>' +
              esc(alert.event || 'Weather alert') +
              '</strong><small>' +
              esc(alert.headline || alert.areaDesc || 'Active NWS alert') +
              '</small><small>NWS · ' +
              esc(alert.severity || 'Severity not stated') +
              '</small>',
          ),
      },
    );
    layer.addTo(state.stateOverlayLayer);
  }
  for (const sample of data.weather || []) {
    if (!Trip.complete(sample.current)) continue;
    const risk = sample.risk,
      color =
        risk?.cls === 'unknown'
          ? '#849cb8'
          : risk?.cls === 'danger'
            ? '#ef746b'
            : risk?.cls === 'caution'
              ? '#e9b45e'
              : '#75c7a8';
    const f = sample.current;
    const marker = L.circleMarker([sample.lat, sample.lon], {
      radius: 8,
      color: '#f2f5f2',
      weight: 2,
      fillColor: color,
      fillOpacity: 1,
      interactive: true,
    });
    marker.bindTooltip(risk?.level || 'WEATHER', { direction: 'top', offset: [0, -7] });
    marker.bindPopup(
      '<strong>' +
        esc(risk?.level || 'WEATHER SAMPLE') +
        '</strong><small>' +
        esc(label(f.weather_code)) +
        ' · ' +
        temp(f.temperature_2m) +
        '°</small><small>Wind ' +
        mph(f.wind_speed_10m) +
        ' mph · Gusts ' +
        mph(f.wind_gusts_10m) +
        ' mph</small><small>Forecast sample · not pavement sensing</small>',
    );
    marker.addTo(state.stateOverlayLayer);
    weatherPoints++;
  }
  const alerts = data.alerts || [],
    events = data.incidents?.events || [];
  for (const event of events) {
    const lat = Number(event.Latitude),
      lon = Number(event.Longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const closure = event.IsFullClosure === true || event.IsFullClosure === 'true',
      color = closure ? '#ef746b' : '#f2b85f';
    const marker = L.circleMarker([lat, lon], {
      radius: 9,
      color: '#fff',
      weight: 2,
      fillColor: color,
      fillOpacity: 1,
    });
    marker.bindTooltip(
      closure ? 'REPORTED FULL CLOSURE' : event.Cached ? 'WORK-ZONE SNAPSHOT' : '511 EVENT',
      { direction: 'top', offset: [0, -7] },
    );
    marker.bindPopup(
      '<strong>' +
        esc(event.EventType || '511 road event') +
        ' · ' +
        esc(event.RoadwayName || 'Road') +
        '</strong><small>' +
        esc(event.Description || event.Comment || event.EventSubType || 'Official 511 event') +
        '</small><small>' +
        esc(event.Severity || 'Severity not provided') +
        (closure ? ' · FULL CLOSURE' : '') +
        '</small>',
    );
    if (event.geometry && !['Point', 'MultiPoint'].includes(event.geometry.type))
      L.geoJSON(
        { type: 'Feature', geometry: event.geometry, properties: {} },
        { style: { color, weight: 5, dashArray: '6 5' }, interactive: false },
      ).addTo(state.stateOverlayLayer);
    if (event.Cached)
      marker.bindPopup(
        '<strong>' +
          esc(event.RoadwayName || 'Work-zone report') +
          '</strong><small>' +
          esc(event.Description || '') +
          '</small><small>Snapshot retrieved ' +
          esc(new Date(event.RetrievedAt).toLocaleString()) +
          (event.Stale ? ' · STALE' : '') +
          '</small>',
      );
    marker.addTo(state.stateOverlayLayer);
  }
  $('state-road-count').textContent = 'MAP TILES READY';
  $('state-alert-count').textContent = data.alertError ? '—' : alerts.length;
  $('state-event-count').textContent = data.incidents?.configured ? events.length : '—';
  $('state-alerts').innerHTML = data.alertError
    ? '<p class="muted">NWS alert feed unavailable: ' + esc(data.alertError) + '</p>'
    : stateAlertMarkup(alerts);
  $('state-incidents').innerHTML = data.incidentError
    ? '<p class="muted">511 feed unavailable: ' + esc(data.incidentError) + '</p>'
    : stateIncidentMarkup(data.incidents || { supported: false });
  const when = new Date(data.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('state-overview-subtitle').textContent =
    (weatherPoints ? weatherPoints + ' weather samples' : 'Weather unavailable') +
    ' · fetched ' +
    when +
    ' · ' +
    (Date.now() - data.checkedAt > 2000 ? 'cached' : 'reports dated separately');
  $('state-data-note').textContent =
    (data.incidents?.summary || '') +
    ' Map colors show forecast-based weather risk, not live traffic speeds or verified pavement conditions. Alert polygons are active NWS areas; 511 pins are official state events when a supported feed and key are available.';
  const visibleRoads = state.roadNetworkLayer?.getLayers().length || 0;
  $('state-road-count').textContent = visibleRoads
    ? visibleRoads.toLocaleString() + ' WEATHER-TINTED ROADS'
    : 'BASE MAP READY';
  $('map-road-count').textContent =
    name.toUpperCase() +
    ' · ' +
    weatherPoints +
    ' WEATHER POINTS · ' +
    alerts.length +
    ' NWS ALERTS · ' +
    events.length +
    ' 511 EVENTS';
  if (data.pending.has('weather')) $('state-overview-subtitle').textContent = 'Checking weather…';
  if (data.pending.has('alerts')) {
    $('state-alert-count').textContent = '…';
    $('state-alerts').textContent = 'Checking NWS…';
  }
  if (data.pending.has('incidents')) {
    $('state-event-count').textContent = '…';
    $('state-incidents').textContent = 'Checking published reports…';
  }
  $('map-hint').classList.remove('visible');
}
function scheduleRoadNetworkLoad() {
  if (!state.map || !state.enableRoadDetails) {
    state.roadNetworkLayer?.clearLayers();
    return;
  }
  clearTimeout(state.roadQueryTimer);
  state.roadQueryTimer = setTimeout(loadRoadNetwork, 650);
}
async function mapWeatherSamples(bounds) {
  const south = bounds.getSouth(),
    west = bounds.getWest(),
    north = bounds.getNorth(),
    east = bounds.getEast(),
    coords = [];
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 3; x++) {
      const lat = +(south + ((north - south) * y) / 2).toFixed(3),
        lon = +(west + ((east - west) * x) / 2).toFixed(3),
        key = lat.toFixed(2) + ',' + lon.toFixed(2),
        cached = state.mapWeatherCache.get(key);
      coords.push({ lat, lon, key, cached });
    }
  const now = Date.now(),
    missing = coords.filter((p) => !p.cached || now - p.cached.time >= 600000);
  let fetched = [];
  if (missing.length) {
    try {
      const q = new URLSearchParams({
          latitude: missing.map((p) => p.lat).join(','),
          longitude: missing.map((p) => p.lon).join(','),
          current: 'temperature_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,visibility',
          wind_speed_unit: 'kmh',
          timezone: 'auto',
        }),
        raw = await requestJson('https://api.open-meteo.com/v1/forecast?' + q, 18000),
        rows = Array.isArray(raw) ? raw : [raw];
      if (rows.length !== missing.length)
        throw Error('Weather service returned an incomplete location batch');
      fetched = rows.map((j, i) => {
        if (!j.current) throw Error('Weather response did not include current conditions');
        const value = {
          lat: missing[i].lat,
          lon: missing[i].lon,
          current: j.current,
          risk: assess(j.current),
        };
        state.mapWeatherCache.set(missing[i].key, { time: now, value });
        return value;
      });
    } catch (error) {
      fetched = missing.map((p) => ({
        lat: p.lat,
        lon: p.lon,
        current: null,
        risk: null,
        error: error.message,
      }));
    }
  }
  let index = 0;
  return coords.map((p) =>
    p.cached && now - p.cached.time < 600000
      ? p.cached.value
      : fetched[index++] || {
          lat: p.lat,
          lon: p.lon,
          current: null,
          risk: null,
          error: 'Weather unavailable',
        },
  );
}
function nearestMapWeather(way, samples) {
  const pts = way.geometry || [];
  if (!pts.length) return null;
  const mid = pts[Math.floor(pts.length / 2)];
  let best = null,
    dist = Infinity;
  for (const sample of samples) {
    const d = (sample.lat - mid.lat) ** 2 + (sample.lon - mid.lon) ** 2;
    if (d < dist) {
      dist = d;
      best = sample;
    }
  }
  return best;
}
async function requestOverpass(query, timeout = 14000, signal) {
  // Providers cover the US. Never accept empty US results from a regional Europe-only server.
  const endpoints = [
    'https://ovp.dresel.systems/api-na/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
  let lastError;
  for (const endpoint of endpoints) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const controller = new AbortController(),
      abort = () => controller.abort(),
      timer = setTimeout(abort, timeout);
    signal?.addEventListener('abort', abort, { once: true });
    try {
      const response = await fetch(endpoint + '?' + new URLSearchParams({ data: query }), {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) throw Error('Road data HTTP ' + response.status);
      const data = await response.json();
      if (!Array.isArray(data.elements) || data.remark) throw Error('Incomplete road data response');
      return data;
    } catch (error) {
      lastError = error;
      if (signal?.aborted) throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
  throw lastError || Error('Road data unavailable');
}
async function loadRoadNetwork() {
  if (!state.map || !state.enableRoadDetails) return;
  if (state.roadQueryBusy) {
    state.roadReloadPending = true;
    return;
  }
  const z = state.map.getZoom();
  if (z < 11) {
    state.roadNetworkLayer.clearLayers();
    state.roadLastBounds = '';
    $('map-hint')?.classList.remove('visible');
    $('map-road-count').textContent = 'ROAD MAP READY · ZOOM IN FOR LOCAL WEATHER OVERLAYS';
    return;
  }
  const bounds = state.map.getBounds(),
    south = bounds.getSouth(),
    west = bounds.getWest(),
    north = bounds.getNorth(),
    east = bounds.getEast(),
    boundsKey = [south, west, north, east].map((n) => n.toFixed(3)).join(',');
  const viewArea = (north - south) * (east - west),
    maxArea = z < 12 ? 1.5 : z < 14 ? 0.8 : 0.35;
  if (viewArea > maxArea) {
    state.roadNetworkLayer.clearLayers();
    state.roadLastBounds = '';
    $('map-road-count').textContent = 'ZOOM CLOSER TO LOAD DETAILED ROADS';
    return;
  }
  if (boundsKey === state.roadLastBounds) return;
  state.roadQueryBusy = true;
  state.roadReloadPending = false;
  $('map-hint')?.classList.remove('visible');
  const L = window.L;
  try {
    let ways = state.roadDataCache.get(boundsKey);
    if (!ways) {
      $('map-road-count').textContent = 'LOADING ROAD NETWORK…';
      const highwayFilter =
        z < 13
          ? 'motorway|trunk|primary|secondary|motorway_link|trunk_link|primary_link|secondary_link'
          : 'motorway|trunk|primary|secondary|tertiary|residential|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link';
      const query =
        '[out:json][timeout:25];(way["highway"~"' +
        highwayFilter +
        '"](' +
        south +
        ',' +
        west +
        ',' +
        north +
        ',' +
        east +
        '););out tags geom;';
      const data = await requestOverpass(query);
      ways = (data.elements || []).filter((way) => way.geometry && way.geometry.length > 1).slice(0, 1600);
      if (!ways.length) throw Error('No road geometry returned for this area');
      state.roadDataCache.set(boundsKey, ways);
      if (state.roadDataCache.size > 12) state.roadDataCache.delete(state.roadDataCache.keys().next().value);
    }
    if (!state.roadNetworkLayer) throw Error('Map layer was not initialized');
    if (!state.enableRoadDetails) return;
    state.roadNetworkLayer.clearLayers();
    let drawn = 0;
    for (const way of ways) {
      const tags = way.tags || {},
        name = tags.name || tags.ref || 'Unnamed road',
        type = (tags.highway || 'road').replace(/_/g, ' '),
        line = L.polyline(
          way.geometry.map((p) => [p.lat, p.lon]),
          { color: '#8b9692', weight: Math.max(5, z >= 14 ? 9 : 7), opacity: 0.9, interactive: true },
        );
      line.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev.originalEvent);
        window.dustinRoadFocus?.inspect(ev.latlng, {
          name,
          ref: tags.ref || '',
          type,
          surface: tags.surface || '',
          maxspeed: tags.maxspeed || '',
          osmId: way.id,
          geometry: way.geometry.map((p) => [p.lon, p.lat]),
        });
      });
      line.addTo(state.roadNetworkLayer);
      drawn++;
    }
    state.roadLastBounds = boundsKey;
    if (state.selectedState) $('state-road-count').textContent = drawn.toLocaleString() + ' ROADS';
    $('map-road-count').textContent = drawn.toLocaleString() + ' ROADS · CHECKING WEATHER…';
    const samples = await mapWeatherSamples(bounds);
    if (
      !state.map ||
      !state.roadNetworkLayer ||
      !state.enableRoadDetails ||
      state.roadLastBounds !== boundsKey
    )
      return;
    let colored = 0;
    state.roadNetworkLayer.eachLayer((line) => {
      const sample = nearestMapWeather(
          { geometry: line.getLatLngs().map((p) => ({ lat: p.lat, lon: p.lng })) },
          samples,
        ),
        risk = sample?.risk;
      if (!risk) return;
      line.setStyle({
        color:
          risk.cls === 'unknown'
            ? '#849cb8'
            : risk.cls === 'danger'
              ? '#e17e72'
              : risk.cls === 'caution'
                ? '#e7b66b'
                : '#8fc8b4',
        opacity: 0.96,
      });
      colored++;
    });
    const failures = samples.filter((sample) => !sample.current).length,
      updated = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    $('map-road-count').textContent =
      drawn.toLocaleString() + ' ROADS · ' + (colored ? 'WEATHER UPDATED ' + updated : 'WEATHER UNAVAILABLE');
    if (failures === samples.length)
      $('map-road-count').textContent = drawn.toLocaleString() + ' ROADS · WEATHER UNAVAILABLE';
    else if (failures)
      $('map-road-count').textContent = drawn.toLocaleString() + ' ROADS · PARTIAL WEATHER · ' + updated;
  } catch (error) {
    console.error('Road map load failed:', error);
    $('map-road-count').textContent =
      (state.roadNetworkLayer?.getLayers().length || 0) + ' ROADS CACHED · REFRESH FAILED';
    state.roadLastBounds = '';
  } finally {
    state.roadQueryBusy = false;
    if (state.roadReloadPending) {
      state.roadReloadPending = false;
      scheduleRoadNetworkLoad();
    } else if (state.map) {
      const current = state.map.getBounds(),
        key = [current.getSouth(), current.getWest(), current.getNorth(), current.getEast()]
          .map((n) => n.toFixed(3))
          .join(',');
      if (key !== boundsKey) scheduleRoadNetworkLoad();
    }
  }
}
function mapFallback(rt, points) {
  const el = $('route-map'),
    coords = rt.geometry.coordinates;
  const lons = coords.map((p) => p[0]),
    lats = coords.map((p) => p[1]),
    minX = Math.min(...lons),
    maxX = Math.max(...lons),
    minY = Math.min(...lats),
    maxY = Math.max(...lats),
    dx = maxX - minX || 1,
    dy = maxY - minY || 1;
  const xy = (p) => [30 + ((p[0] - minX) / dx) * 640, 220 - ((p[1] - minY) / dy) * 180];
  const path = coords
    .filter((_, i) => i % Math.max(1, Math.floor(coords.length / 450)) === 0 || i === coords.length - 1)
    .map((p, i) => {
      const v = xy(p);
      return (i ? 'L' : 'M') + v[0].toFixed(1) + ',' + v[1].toFixed(1);
    })
    .join(' ');
  const dots = points
    .map((p, i) => {
      const v = xy([p.lon, p.lat]);
      return (
        '<circle cx="' +
        v[0] +
        '" cy="' +
        v[1] +
        '" r="6" fill="' +
        (i === 0 ? '#b8d7d2' : i === points.length - 1 ? '#e7b66b' : '#d5c49d') +
        '" stroke="#101719" stroke-width="3"/>'
      );
    })
    .join('');
  el.innerHTML =
    '<svg viewBox="0 0 700 250" role="img" aria-label="Schematic driving route with weather checkpoints" preserveAspectRatio="xMidYMid meet"><defs><pattern id="mapgrid" width="35" height="35" patternUnits="userSpaceOnUse"><path d="M35 0H0V35" fill="none" stroke="#344149" stroke-width=".7"/></pattern></defs><rect width="700" height="250" fill="#172025"/><rect width="700" height="250" fill="url(#mapgrid)"/><path d="' +
    path +
    '" fill="none" stroke="#31433f" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="' +
    path +
    '" fill="none" stroke="#b8d7d2" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
    dots +
    '</svg>';
}

function distanceMeters(a, b) {
  const R = 6371000,
    rad = (x) => (x * Math.PI) / 180,
    dLat = rad(b.lat - a.lat),
    dLon = rad(b.lon - a.lon),
    x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function nearestRouteDistance(point, route) {
  let best = Infinity;
  for (
    let i = 0;
    i < route.geometry.coordinates.length;
    i += Math.max(1, Math.floor(route.geometry.coordinates.length / 350))
  ) {
    const c = route.geometry.coordinates[i];
    best = Math.min(best, distanceMeters(point, { lat: c[1], lon: c[0] }));
  }
  return best;
}
const native511 = {
  Idaho: { code: 'ID', base: 'https://511.idaho.gov', keyUrl: 'https://511.idaho.gov/developers/doc' },
  Alaska: { code: 'AK', base: 'https://511.alaska.gov', keyUrl: 'https://511.alaska.gov/developers/doc' },
  Arizona: { code: 'AZ', base: 'https://az511.gov', keyUrl: 'https://az511.gov/developers/doc' },
  Nevada: {
    code: 'NV',
    base: 'https://www.nvroads.com',
    keyUrl: 'https://prod-nv.ibi511.com/developers/doc',
  },
  Georgia: { code: 'GA', base: 'https://511ga.org', keyUrl: 'https://511ga.org/developers/doc' },
  Louisiana: { code: 'LA', base: 'https://511la.org', keyUrl: 'https://511la.org/developers/doc' },
  Wisconsin: { code: 'WI', base: 'https://511wi.gov', keyUrl: 'https://511wi.gov/developers/doc' },
};
async function nativeStateIncidents(stateName, point) {
  const config = native511[stateName];
  if (!config) return { supported: false, configured: false, events: [] };
  const key = state.incidentKeys[config.code] || (config.code === 'ID' ? state.incidentKey : '');
  if (!key) return { supported: true, configured: false, events: [], config };
  const url = config.base + '/api/v2/get/event?' + new URLSearchParams({ key, format: 'json' });
  const data = await requestJson(url, 12000),
    rows = Array.isArray(data) ? data : data.Events || data.events || [];
  return {
    supported: true,
    configured: true,
    config,
    events: rows.filter(
      (e) =>
        Number.isFinite(+e.Latitude) &&
        Number.isFinite(+e.Longitude) &&
        (!point || distanceMeters(point, { lat: +e.Latitude, lon: +e.Longitude }) < 8000),
    ),
  };
}
async function inspectRoadSegment(latlng, roadInfo = {}) {
  const point = { lat: latlng.lat, lon: latlng.lng };
  state.selectedRoad = { ...point, ...roadInfo };
  const panel = $('road-inspector');
  panel.hidden = false;
  $('road-inspector-title').textContent = 'Checking selected road…';
  $('road-inspector-meta').textContent = point.lat.toFixed(4) + ', ' + point.lon.toFixed(4);
  $('road-inspector-results').innerHTML =
    '<p class="muted">Looking up the road, forecast and official alerts…</p>';
  $('reroute-road').hidden = true;
  try {
    const [place, weather] = await Promise.all([reverse(point.lat, point.lon), wx(point)]);
    state.selectedRoad = { ...point, ...place, ...roadInfo, weather };
    const f = weather.current,
      risk = assess({
        weather_code: f.weather_code,
        wind_speed_10m: f.wind_speed_10m,
        wind_gusts_10m: f.wind_gusts_10m,
        visibility: f.visibility,
        precipitation: f.precipitation,
      });
    const [alertResult, incidentResult] = await Promise.allSettled([
      requestJson('https://api.weather.gov/alerts/active?point=' + point.lat + ',' + point.lon, 10000, {
        Accept: 'application/geo+json',
      }),
      stateIncidents(stateFor(place.region), point),
    ]);
    let alertsFound =
      alertResult.status === 'fulfilled' ? (alertResult.value.features || []).map((x) => x.properties) : [];
    let events = incidentResult.status === 'fulfilled' ? incidentResult.value.events : [];
    let incidentConfigured = incidentResult.status === 'fulfilled' && incidentResult.value.configured;
    const incidentConfig = incidentResult.status === 'fulfilled' ? incidentResult.value.config : null;
    const incidentSupported = incidentResult.status === 'fulfilled' && incidentResult.value.supported;
    const incidentMarkup = events.length
      ? events
          .map(
            (e) =>
              '<div class="road-event ' +
              (e.IsFullClosure ? 'road-event-danger' : '') +
              '"><strong>' +
              esc(e.EventType || 'Road event') +
              ' · ' +
              esc(e.RoadwayName || 'Road') +
              '</strong><small>' +
              esc(e.Description || e.Comment || e.EventSubType || 'Official 511 event') +
              '</small><small>' +
              esc(e.Severity || 'Severity not provided') +
              (e.IsFullClosure ? ' · FULL CLOSURE' : '') +
              '</small></div>',
          )
          .join('')
      : incidentConfigured
        ? '<p class="muted">No ' +
          esc(incidentConfig?.code || '511') +
          ' traffic events found within 5 miles of this point.</p>'
        : incidentSupported
          ? '<p class="muted">Connect a ' +
            esc(incidentConfig.code) +
            ' 511 developer key to load this state’s official live road events. Use MANAGE 511 KEYS above.</p>'
          : '<p class="muted">No direct state incident API is configured here yet. Open the official 511 / DOT source below.</p>';
    const alertMarkup = alertsFound.length
      ? alertsFound
          .map(
            (x) =>
              '<div class="road-event ' +
              (['Extreme', 'Severe'].includes(x.severity) ? 'road-event-danger' : '') +
              '"><strong>' +
              esc(x.event || 'Weather alert') +
              '</strong><small>' +
              esc(x.headline || x.areaDesc || 'Active NWS alert') +
              '</small><small>NWS · ' +
              esc(x.severity || 'Severity not stated') +
              '</small></div>',
          )
          .join('')
      : '<p class="muted">No active National Weather Service alerts returned for this point.</p>';
    const official = roads[place.region] || roads[stateFor(place.region)] || null;
    $('road-inspector-title').textContent = roadInfo.name || place.name || 'Selected road segment';
    $('road-inspector-meta').textContent = [
      roadInfo.type,
      roadInfo.ref,
      place.region || 'State not identified',
      point.lat.toFixed(4) + ', ' + point.lon.toFixed(4),
    ]
      .filter(Boolean)
      .join(' · ');
    $('road-inspector-results').innerHTML =
      (roadInfo.name
        ? '<div class="road-event"><strong>ROAD DETAILS</strong><small>' +
          esc(roadInfo.name) +
          (roadInfo.type ? ' · ' + esc(roadInfo.type) : '') +
          (roadInfo.surface ? ' · ' + esc(roadInfo.surface) : '') +
          (roadInfo.maxspeed ? ' · Posted speed: ' + esc(roadInfo.maxspeed) : '') +
          '</small></div>'
        : '') +
      '<div class="inspector-weather"><span class="risk-tag ' +
      risk.cls +
      '">' +
      risk.level +
      '</span><strong>' +
      temp(f.temperature_2m) +
      '° · ' +
      esc(label(f.weather_code)) +
      '</strong><small>Wind ' +
      mph(f.wind_speed_10m) +
      ' mph · Gusts ' +
      mph(f.wind_gusts_10m) +
      ' mph · Visibility ' +
      (f.visibility / 1609.34).toFixed(1) +
      ' mi</small></div><h4>WEATHER ALERTS</h4>' +
      alertMarkup +
      '<h4>ROAD EVENTS / ACCIDENTS</h4>' +
      incidentMarkup +
      (official
        ? '<a class="inspector-official" href="' +
          official[1] +
          '" target="_blank" rel="noopener">OPEN ' +
          esc(official[0].toUpperCase()) +
          ' LIVE MAP ↗</a>'
        : '');
    const closure = events.some(
      (e) =>
        e.IsFullClosure || /closed|closure|blocked/i.test((e.Description || '') + ' ' + (e.EventType || '')),
    );
    const danger =
      risk.cls === 'danger' || alertsFound.some((x) => ['Extreme', 'Severe'].includes(x.severity));
    if (state.route && (closure || danger)) {
      const alternatives = state.routeChoices
        .map((route, index) => ({ route, index, clearance: nearestRouteDistance(point, route) }))
        .filter((x) => x.clearance > 2500)
        .sort((x, y) => y.clearance - x.clearance);
      if (alternatives.length) {
        state.suggestedRoute = alternatives[0].index;
        $('reroute-road').hidden = false;
        $('reroute-road').textContent = 'USE ALTERNATE ROUTE ' + (alternatives[0].index + 1) + ' ↗';
        $('reroute-road-note').textContent =
          'Alternative route avoids this selected point by approximately ' +
          (alternatives[0].clearance / 1000).toFixed(1) +
          ' km. Verify the full route and official restrictions.';
      } else {
        $('reroute-road-note').textContent =
          'No available route alternative clearly avoids this point. Try a new destination waypoint or consult the official DOT.';
      }
    } else {
      $('reroute-road-note').textContent = state.route
        ? 'No high-risk weather alert or confirmed full closure was detected at this point. This is not a guarantee that the road is clear.'
        : 'Route planning is optional. Use the map to inspect any road; select ROUTE PLANNER only when you want a trip-specific alternative.';
    }
  } catch (err) {
    $('road-inspector-results').innerHTML =
      '<p class="muted">Could not load all live details: ' +
      esc(err.message) +
      '. Try again or use the official state 511 link.</p>';
    $('road-inspector-title').textContent = 'Selected road segment';
  }
}
function manage511Keys() {
  const choices = Object.entries(native511)
    .map(([name, v]) => v.code + ' = ' + name)
    .join('\n');
  const code = (
    prompt(
      'Which state key are you adding or clearing? Enter a code: ID, AK, AZ, GA, LA, NV or WI.\n\n' + choices,
    ) || ''
  )
    .trim()
    .toUpperCase();
  const config = Object.values(native511).find((x) => x.code === code);
  if (!config) {
    toast('That state is not in the current direct-API integration list.');
    return;
  }
  const key = prompt(
    'Paste the ' +
      code +
      ' 511 developer API key from ' +
      config.keyUrl +
      '. Leave blank to clear it. The key is stored in this browser only.',
  );
  if (key === null) return;
  state.stateDataCache.clear();
  state.incidentKeys[code] = key.trim();
  if (code === 'ID') state.incidentKey = key.trim();
  savePrefs();
  toast(key.trim() ? code + ' 511 key saved on this device.' : code + ' 511 key cleared.');
  if (state.selectedState) {
    state.stateDataCache.delete(state.selectedState);
    selectState(state.selectedState);
  }
  if (state.selectedRoad && state.route) inspectRoadSegment(state.selectedRoad);
}
async function applySuggestedRoute() {
  if (!state.route || state.suggestedRoute == null) return;
  state.preferredRouteIndex = state.suggestedRoute;
  await check(new Event('submit', { cancelable: true, preventDefault() {} }));
}

function useCurrentLocation() {
  if (!navigator.geolocation) {
    msg('Location unavailable. Enter a city.');
    return;
  }
  msg('Getting your location…');
  navigator.geolocation.getCurrentPosition(
    (p) => {
      const lat = p.coords.latitude,
        lon = p.coords.longitude;
      rememberPlace('origin-input', {
        lat,
        lon,
        name: lat.toFixed(5) + ', ' + lon.toFixed(5),
        region: regionAt({ lat, lon }),
      });
      msg('GPS starting point set. Add your destination.');
    },
    (e) =>
      msg(
        e.code === 1
          ? 'Location permission denied. Enter a city instead.'
          : 'Location unavailable. Enter a city instead.',
      ),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
  );
}
function saveTrip() {
  if (!state.route) return;
  let a = saved().filter((x) => x.a.name !== state.route.a.name || x.b.name !== state.route.b.name);
  const coords = state.route.rt.geometry?.coordinates || [],
    stride = Math.max(1, Math.ceil(coords.length / 160)),
    sampled = coords
      .filter((_, i) => i % stride === 0 || i === coords.length - 1)
      .map((c) => [+c[1].toFixed(5), +c[0].toFixed(5)]);
  const snapshot = {
    checkedAt: new Date(state.route.checkedAt).toISOString(),
    departure: state.route.points[0].departure,
    checkpoints: state.route.points.map((p) => {
      const { f, available, target } = forecast(p, state.route.rt.duration);
      return {
        name: p.name,
        mile: Math.round(p.distanceKm * 0.621371),
        target,
        weather: available
          ? label(f.weather_code) +
            ' · ' +
            temp(f.temperature_2m) +
            (state.settings.unit === 'celsius' ? '°C' : '°F') +
            ' · gust ' +
            mph(f.wind_gusts_10m) +
            ' mph'
          : 'Unavailable',
      };
    }),
    distanceMiles: Math.round(state.route.rt.distance / 1609.34),
    minutes: Math.round(state.route.rt.duration / 60),
    risk: $('risk-indicator').textContent,
    description: $('risk-description').textContent,
    alertCount: $('alerts-count').textContent,
    coords: sampled,
  };
  a.unshift({ a: state.route.a, b: state.route.b, date: new Date().toISOString(), snapshot });
  try {
    localStorage.setItem(
      STORE,
      JSON.stringify({
        settings: state.settings,
        truck: state.truck,
        incidentKey: state.incidentKey,
        incidentKeys: state.incidentKeys,
        savedRoutes: a.slice(0, 8),
      }),
    );
    savedView();
    toast('Trip saved with an offline snapshot.');
  } catch {
    toast('Could not save trip. Device storage may be full.');
  }
}
function mapsURL({ a, b }) {
  return (
    'https://www.google.com/maps/dir/?' +
    new URLSearchParams({
      api: 1,
      origin: a.lat + ',' + a.lon,
      destination: b.lat + ',' + b.lon,
      travelmode: 'driving',
    })
  );
}
function openMaps() {
  if (state.route) window.open(mapsURL(state.route), '_blank', 'noopener');
}
async function shareTrip() {
  if (!state.route) return;
  let { a, b } = state.route,
    t = "Dustin's Trucking: " + a.name + ' to ' + b.name;
  if (navigator.share) {
    try {
      await navigator.share({ title: "Dustin's Trucking trip", text: t, url: mapsURL(state.route) });
    } catch {}
  } else {
    try {
      await navigator.clipboard.writeText(t + ' ' + mapsURL(state.route));
      toast('Trip details copied.');
    } catch {
      toast(t);
    }
  }
}
async function wake() {
  try {
    if (state.wake) {
      await state.wake.release();
      state.wake = null;
      $('wake-lock').textContent = '◉ KEEP SCREEN ON';
      return;
    }
    if (!navigator.wakeLock) {
      toast('Screen wake lock is not supported.');
      return;
    }
    state.wake = await navigator.wakeLock.request('screen');
    $('wake-lock').textContent = '◉ SCREEN ON';
    state.wake.addEventListener('release', () => {
      $('wake-lock').textContent = '◉ KEEP SCREEN ON';
      state.wake = null;
    });
  } catch {
    toast('Could not keep screen awake.');
  }
}
function editTruck() {
  $('truck-length').value = state.truck.length;
  $('truck-height').value = state.truck.height;
  $('truck-weight').value = state.truck.weight;
  $('truck-dialog').showModal();
}
function bindPlaceSearch(inputId, listId) {
  const input = $(inputId),
    list = $(listId);
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 3) {
      list.innerHTML = '';
      return;
    }
    timer = setTimeout(async () => {
      const results = await searchPlaces(q);
      if (input.value.trim() !== q) return;
      list.innerHTML = results.map((p) => '<option value="' + esc(p.name) + '"></option>').join('');
    }, 350);
  });
}
function locateMap() {
  if (!navigator.geolocation) {
    toast('Location is not available on this device.');
    return;
  }
  toast('Finding your location…');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const p = [pos.coords.latitude, pos.coords.longitude];
      state.map?.setView(p, navigator.onLine ? 13 : 8);
      if (state.gps) state.gps.remove();
      state.gps = L.circleMarker(p, {
        radius: 8,
        weight: 3,
        color: '#fff',
        fillColor: '#178bed',
        fillOpacity: 1,
      })
        .addTo(state.map)
        .bindTooltip('GPS fix · ' + new Date().toLocaleTimeString());
    },
    () => toast('Location permission was unavailable. You can still pan and zoom anywhere.'),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
  );
}
function init() {
  $('today-label').textContent = new Date()
    .toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })
    .toUpperCase();
  $('footer-year').textContent = new Date().getFullYear();
  prefs();
  savedView();
  mapInit();
  if ($('map-locate')) $('map-locate').onclick = locateMap;
  if ($('state-select')) $('state-select').addEventListener('change', (e) => selectState(e.target.value));
  if ($('manage-state-keys')) $('manage-state-keys').onclick = manage511Keys;
  if ($('state-back'))
    $('state-back').onclick = () => {
      clearRegion();
      state.roadNetworkLayer.clearLayers();
      state.roadLastBounds = '';
      $('state-overview').hidden = true;
      $('road-inspector').hidden = true;
      state.map?.fitBounds([
        [24.5, -125],
        [49, -66],
      ]);
      $('state-select').value = '';
      $('map-road-count').textContent = 'U.S. ROAD NETWORK · ZOOM IN FOR ROAD DETAILS';
      $('map-hint').textContent =
        'PAN THE U.S. MAP · ZOOM IN FOR ROAD DETAILS · SELECT A STATE FOR CONDITIONS';
      $('map-hint').classList.add('visible');
      scheduleRoadNetworkLoad();
    };
  bindPlaceSearch('origin-input', 'origin-suggestions');
  bindPlaceSearch('destination-input', 'destination-suggestions');
  $('route-form').addEventListener('submit', check);
  $('reroute-road').onclick = applySuggestedRoute;
  $('set-idaho-key').onclick = manage511Keys;
  $('use-location').onclick = useCurrentLocation;
  $('settings-button').onclick = () => $('settings-dialog').showModal();
  $('save-settings').onclick = () => {
    state.stateDataCache.clear();
    state.settings.wind = +$('wind-threshold').value;
    state.settings.unit = $('temp-unit').value;
    state.settings.speed = +$('planning-speed').value;
    savePrefs();
    refreshPlanningSpeed();
    toast('Preferences saved.');
  };
  $('clear-route').onclick = clearTrip;
  $('open-maps').onclick = openMaps;
  $('save-route').onclick = saveTrip;
  $('refresh-route').onclick = () => $('route-form').requestSubmit();
  $('wake-lock').onclick = wake;
  $('share-route').onclick = shareTrip;
  $('edit-truck').onclick = editTruck;
  $('edit-truck-settings').onclick = () => {
    $('settings-dialog').close();
    editTruck();
  };
  $('save-truck').onclick = () => {
    state.truck = {
      length: $('truck-length').value,
      height: $('truck-height').value,
      weight: $('truck-weight').value,
    };
    savePrefs();
    truckView();
    toast('Truck profile saved on this device.');
  };
  $('clear-saved').onclick = () => {
    try {
      localStorage.setItem(
        STORE,
        JSON.stringify({
          settings: state.settings,
          truck: state.truck,
          incidentKeys: state.incidentKeys,
          savedRoutes: [],
        }),
      );
      savedView();
    } catch {}
  };
  if ('serviceWorker' in navigator && location.protocol !== 'file:')
    navigator.serviceWorker.register('./sw.js').catch(() => {});
}
document.addEventListener('DOMContentLoaded', init);
async function stateIncidents(name, point) {
  return window.dustinTraffic ? window.dustinTraffic.nearby(name, point) : nativeStateIncidents(name, point);
}
async function stateWideIncidents(name, feature) {
  return window.dustinTraffic
    ? window.dustinTraffic.nearby(name, null)
    : nativeStateWideIncidents(name, feature);
}
