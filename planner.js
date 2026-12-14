/* Route geometry is usable as soon as it arrives. Forecast, terrain, alert and work-zone
   lookups update independently, and an old request can never replace a newer route. */
let tripController;
const stopTripCheck = () => {
  tripController?.abort();
  $('route-form').querySelector('[type=submit] span').textContent = 'Check route weather';
};
function clearTrip() {
  stopTripCheck();
  state.route = null;
  state.routeChoices = [];
  state.preferredRouteIndex = 0;
  state.layer?.remove();
  state.layer = null;
  state.markers.forEach((m) => m.remove());
  state.markers = [];
  $('route-options').replaceChildren();
  $('route-results').hidden = $('map-route-banner').hidden = $('road-summary').hidden = true;
  window.dustinRoadFocus?.clearPreview();
  window.dustinDecision?.refresh();
  msg('Enter your start and destination to check conditions.');
}
function updateFuel() {
  const miles = state.route?.rt.distance / 1609.34;
  const estimate = Trip.fuel(miles, +$('mpg').value, +$('diesel').value);
  $('fuel-estimate').textContent =
    !estimate || !miles
      ? 'Enter your own fuel economy and diesel price.'
      : estimate.gallons.toFixed(1) +
        ' gal · ' +
        estimate.cost.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) +
        ' estimated one way';
}
function paintTrip(route, fit = false) {
  const { rt, points } = route;
  const samples = points.map((p) => forecast(p, rt.duration)),
    count = samples.filter((s) => s.available).length;
  const arrival = new Date(points[0].departure + rt.duration * 1000);
  $('route-title').textContent = route.a.name.split(',')[0] + ' → ' + route.b.name.split(',')[0];
  $('route-subtitle').textContent =
    'Arrival around ' +
    arrival.toLocaleString([], {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }) +
    ' · excludes breaks';
  $('route-distance').textContent = Math.round(rt.distance / 1609.34).toLocaleString() + ' mi';
  $('route-duration').textContent = Trip.duration(rt.duration);
  $('checkpoint-count').textContent = points.length;
  $('route-weather-time').textContent = route.loading
    ? 'Checking forecast…'
    : count +
      ' of ' +
      points.length +
      ' covered · ' +
      new Date(route.checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const risks = samples.map((s) => assess(s.f));
  const high = risks.find((r) => r.cls === 'danger') || risks.find((r) => r.cls === 'caution');
  const warning = high || risks.find((r) => r.cls === 'unknown') || risks[0];
  const missing = count !== points.length;
  $('risk-indicator').textContent = route.loading ? 'CHECKING' : warning.level;
  $('risk-title').textContent = route.loading
    ? 'Checking forecast…'
    : high
      ? high.cls === 'danger'
        ? 'High forecast risk'
        : 'Weather caution'
      : missing
        ? count
          ? 'Partial forecast'
          : 'Forecast unavailable'
        : 'Lower forecast risk';
  $('risk-description').textContent = route.loading
    ? 'Waiting for checkpoint forecasts.'
    : warning.text + (missing ? ' ' + count + ' of ' + points.length + ' checkpoints covered.' : '');
  $('risk-card').dataset.risk = warning.cls;
  $('risk-icon').textContent = high ? '!' : missing ? '?' : '✓';
  if (Trip.complete(points[0].weather?.current)) current(points[0].weather, route.a.name);
  document.querySelector('.weather-now').hidden = !Trip.complete(points[0].weather?.current);
  checkpointView(points, rt);
  stateConditionsView(points, rt);
  roadView(points);
  updateFuel();
  mapView(rt, points, fit);
  $('route-results').hidden = false;
  $('empty-state').hidden = true;
  $('connection-label').textContent = count ? 'Forecast received' : 'Weather pending';
}
function checkpointView(points, rt) {
  $('checkpoint-list').innerHTML = points
    .map((p, i) => {
      const { target, f, available } = forecast(p, rt.duration),
        r = assess(f);
      const eta = new Date(target).toLocaleString([], {
        weekday: 'short',
        hour: 'numeric',
        minute: '2-digit',
      });
      const detail = available
        ? [
            label(f.weather_code),
            mph(f.wind_speed_10m) + ' mph wind',
            Number.isFinite(f.precipitation_probability) ? f.precipitation_probability + '% precip.' : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : 'Forecast unavailable';
      return (
        '<button class="checkpoint" type="button"><span>' +
        (i === 0 ? 'Start' : i === points.length - 1 ? 'End' : Math.round(p.distanceKm * 0.621371) + ' mi') +
        '<small>' +
        esc(eta) +
        '</small></span><span><strong>' +
        esc(p.name) +
        '</strong><small>' +
        esc(detail) +
        '</small><b class="risk-tag ' +
        r.cls +
        '">' +
        r.level +
        '</b></span><span>' +
        (available ? temp(f.temperature_2m) + '°' : '—') +
        '<small>' +
        (available ? 'Gust ' + mph(f.wind_gusts_10m) + ' mph' : '') +
        '</small></span></button>'
      );
    })
    .join('');
  Array.from($('checkpoint-list').children).forEach(
    (button, i) =>
      (button.onclick = () => {
        $('close-map-sheet').click();
        const p = points[i];
        state.map.setView([p.lat, p.lon], 10);
        state.markers[i]?.openTooltip();
      }),
  );
}
function stateConditionsView(points, rt) {
  const groups = new Map();
  for (const p of points)
    if (p.region) {
      if (!groups.has(p.region)) groups.set(p.region, []);
      groups.get(p.region).push(assess(forecast(p, rt.duration).f));
    }
  $('state-condition-list').innerHTML =
    Array.from(groups, ([name, items]) => {
      const worst =
        items.find((i) => i.cls === 'danger') ||
        items.find((i) => i.cls === 'caution') ||
        items.find((i) => i.cls === 'unknown') ||
        items[0];
      return (
        '<button type="button" class="state-condition" data-state="' +
        esc(name) +
        '"><span>' +
        esc(name) +
        '<small>' +
        items.filter((i) => i.cls !== 'unknown').length +
        ' of ' +
        items.length +
        ' forecasts</small></span><b class="risk-tag ' +
        worst.cls +
        '">' +
        worst.level +
        '</b></button>'
      );
    }).join('') || 'State coverage unavailable';
  $('state-condition-list')
    .querySelectorAll('button')
    .forEach(
      (b) =>
        (b.onclick = () => {
          $('close-map-sheet').click();
          selectState(b.dataset.state);
        }),
    );
}
async function getForecasts(points, signal) {
  const days = Math.min(
    16,
    Math.max(2, Math.ceil((points[0].departure - Date.now() + state.route.rt.duration) / 864e5) + 2),
  );
  const groups = [];
  for (let i = 0; i < points.length; i += 7) groups.push(points.slice(i, i + 7));
  await Promise.allSettled(
    groups.map(async (batch) => {
      const q = new URLSearchParams({
        latitude: batch.map((p) => p.lat.toFixed(5)),
        longitude: batch.map((p) => p.lon.toFixed(5)),
        current: 'temperature_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,visibility',
        hourly:
          'temperature_2m,precipitation_probability,precipitation,snowfall,weather_code,wind_speed_10m,wind_gusts_10m,visibility',
        forecast_days: days,
        timezone: 'GMT',
        timeformat: 'unixtime',
        wind_speed_unit: 'kmh',
      });
      const res = await requestJson('https://api.open-meteo.com/v1/forecast?' + q, 12000, undefined, signal);
      const rows = Array.isArray(res) ? res : [res];
      if (rows.length === batch.length) rows.forEach((r, i) => (batch[i].weather = r));
    }),
  );
}
async function getAlerts(points, signal) {
  const samples = Trip.spread(points);
  const results = await Promise.allSettled(
    samples.map(async (p) => {
      const data = await requestJson(
        'https://api.weather.gov/alerts/active?point=' + p.lat.toFixed(4) + ',' + p.lon.toFixed(4),
        10000,
        { Accept: 'application/geo+json' },
        signal,
      );
      if (!Array.isArray(data.features)) throw Error('Invalid NWS data');
      return data.features.map((f) => ({ ...f.properties, pointName: p.name }));
    }),
  );
  if (signal.aborted) return;
  const ok = results.filter((r) => r.status === 'fulfilled');
  const unique = new Map();
  for (const a of ok.flatMap((r) => r.value)) unique.set(a.id || a.headline || a.event, a);
  const rank = { Extreme: 4, Severe: 3, Moderate: 2, Minor: 1 };
  const items = [...unique.values()].sort((a, b) => (rank[b.severity] || 0) - (rank[a.severity] || 0));
  alertsView(items);
  $('alerts-count').textContent = ok.length
    ? items.length + ' ACTIVE' + (ok.length < samples.length ? ' · PARTIAL' : '')
    : 'UNAVAILABLE';
  $('alerts-title').textContent = !ok.length
    ? 'NWS unavailable'
    : items.length
      ? 'Active alerts near route'
      : 'No alerts returned at checked points';
  if (!ok.length) $('alerts-list').textContent = 'Check the official weather service before departure.';
  $('alerts-panel').querySelector('.source-note').textContent =
    'NWS · ' +
    ok.length +
    ' of ' +
    samples.length +
    ' locations checked. Alerts between samples can be missed.';
}
function mapView(rt, points, fit) {
  if (!mapInit()) {
    mapFallback(rt, points);
    return;
  }
  state.layer?.remove();
  state.markers.forEach((m) => m.remove());
  state.layer = L.layerGroup().addTo(state.map);
  const coords = rt.geometry.coordinates,
    base = coords.map(([x, y]) => [y, x]);
  L.polyline(base, { color: '#0a172a', weight: 10, opacity: 0.82, interactive: false }).addTo(state.layer);
  const colors = { danger: '#ef5947', caution: '#ffb834', unknown: '#849cb8', '': '#32c58b' };
  for (let i = 0; i < points.length - 1; i++) {
    const geometry = Trip.segment(coords, points[i], points[i + 1]);
    const line = geometry.map(([x, y]) => [y, x]);
    const risks = points.slice(i, i + 2).map((p) => assess(forecast(p, rt.duration).f).cls);
    const risk = ['danger', 'caution', 'unknown', ''].find((k) => risks.includes(k));
    L.polyline(line, { color: colors[risk], weight: 6, interactive: false }).addTo(state.layer);
    L.polyline(line, { weight: 20, opacity: 0, bubblingMouseEvents: false })
      .addTo(state.layer)
      .on('click', (ev) =>
        window.dustinRoadFocus.inspect(ev.latlng, { name: 'Planned route segment', geometry }),
      );
  }
  state.markers = points.map((p, i) => {
    const r = assess(forecast(p, rt.duration).f);
    return L.circleMarker([p.lat, p.lon], {
      radius: !i || i === points.length - 1 ? 8 : 5,
      color: '#fff',
      weight: 2,
      fillColor: colors[r.cls],
      fillOpacity: 1,
    })
      .bindTooltip(esc(p.name) + ' · ' + r.level)
      .addTo(state.map);
  });
  if (fit) {
    state.map.fitBounds(L.latLngBounds(base), mapPadding());
    $('map-sheet').scrollTop = 0;
  }
}
function mapPadding() {
  return innerWidth >= 860
    ? { paddingTopLeft: [460, 100], paddingBottomRight: [90, 70], maxZoom: 12 }
    : {
        paddingTopLeft: [35, Math.min(149, innerHeight * 0.18)],
        paddingBottomRight: [42, Math.round(innerHeight * 0.49)],
        maxZoom: 12,
      };
}
function refreshPlanningSpeed() {
  if (!state.route) return;
  for (const r of state.routeChoices) r.duration = (r.distance / 1609.34 / state.settings.speed) * 3600;
  routeOptionsView();
  paintTrip(state.route);
  $('trip-status').textContent = $('risk-indicator').textContent + ' · NWS ' + $('alerts-count').textContent;
}
async function check(e) {
  e.preventDefault();
  const origin = $('origin-input').value.trim(),
    destination = $('destination-input').value.trim();
  const departure = $('leave-at').value ? Date.parse($('leave-at').value) : Date.now();
  if (!origin || !destination) return;
  if (!Number.isFinite(departure) || departure < Date.now() - 60000) {
    msg('Pick a future departure, or leave it blank for now.');
    return;
  }
  if (!navigator.onLine) {
    msg('Routing needs a connection. Open a saved trip for its last snapshot.');
    return;
  }
  const prev = state.route;
  const reuse = prev && prev.a.name === origin && prev.b.name === destination && state.routeChoices.length;
  if (!reuse) clearTrip();
  else stopTripCheck();
  window.dustinRoadFocus?.clearPreview();
  tripController = new AbortController();
  const { signal } = tripController;
  const button = $('route-form').querySelector('[type=submit] span');
  button.textContent = 'Checking…';
  msg('Finding the driving route…');
  try {
    const [a, b] = reuse
      ? [prev.a, prev.b]
      : await Promise.all([
          resolvePlace('origin-input', origin),
          resolvePlace('destination-input', destination),
        ]);
    if (signal.aborted) return;
    const routes = reuse ? state.routeChoices : await getRoutes(a, b, signal);
    if (signal.aborted) return;
    state.routeChoices = routes;
    for (const r of routes) r.duration = (r.distance / 1609.34 / state.settings.speed) * 3600;
    const rt = routes[state.preferredRouteIndex] || routes[0];
    const points = Trip.sample(rt.geometry.coordinates, rt.distance / 1000);
    points.forEach((p, i) => {
      const where = i === 0 ? a : i === points.length - 1 ? b : null;
      p.region = regionAt(p) || where?.region || '';
      p.name = where?.name || p.region || p.lat.toFixed(2) + ', ' + p.lon.toFixed(2);
      p.departure = departure;
    });
    const route = (state.route = { a, b, rt, points, loading: true, checkedAt: Date.now() });
    rememberPlace('origin-input', a);
    rememberPlace('destination-input', b);
    $('alerts-title').textContent = 'Checking NWS…';
    $('alerts-count').textContent = '—';
    $('alerts-list').replaceChildren();
    $('elevation-summary').textContent = 'Checking terrain…';
    $('work-zones').textContent = 'Checking published reports…';
    $('save-route').disabled = true;
    window.dustinDecision?.refresh();
    routeOptionsView();
    paintTrip(route, true);
    msg('Driving route loaded. Checking forecasts and reports…');
    $('trip-status').textContent = 'Checking forecasts and reports…';
    const jobs = [
      getForecasts(points, signal).then(() => {
        if (signal.aborted) return;
        route.loading = false;
        route.checkedAt = Date.now();
        paintTrip(route);
      }),
      getAlerts(points, signal),
      elevation(points, signal).then((values) => {
        if (!signal.aborted) elevationView(points, values);
      }),
      window.dustinTraffic.corridor(route, signal),
    ];
    await Promise.all(jobs);
    if (signal.aborted) return;
    $('trip-status').textContent =
      $('risk-indicator').textContent + ' · NWS ' + $('alerts-count').textContent;
    msg('Review the available reports. Driving routes do not check truck restrictions.');
  } catch (err) {
    if (signal.aborted) return;
    if (state.route) $('trip-status').textContent = 'Some trip data failed to load.';
    msg(err.message || 'Could not check this route.');
    toast(err.message);
  } finally {
    if (!signal.aborted) {
      button.textContent = 'Check route weather';
      $('save-route').disabled = false;
    }
  }
}
