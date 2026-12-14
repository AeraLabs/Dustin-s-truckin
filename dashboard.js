/* Map controls and panel ownership. All actions reuse the map and planner handlers. */
window.dashboard = (() => {
  const paths = {
    explore: 'M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3zM9 2v17m6-14v17',
    saved: 'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4z',
    reports: 'M11 4a1.15 1.15 0 0 1 2 0l9 15a1.2 1.2 0 0 1-1 2H3a1.2 1.2 0 0 1-1-2zM12 9v4m0 4h.01',
    tools: 'M12 2L2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5',
    plan: 'M8 18H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8M3 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M16 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
    stops:
      'M2 6h12v11H9m-5 0H2zM14 9h4l4 5v3h-2m-5 0h-1M4 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m11 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
    parking: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M10 17V7h3a3 3 0 0 1 0 6h-3',
    rest: 'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2',
    fuel: 'M3 21h12M5 21V5q0-2 2-2h5q2 0 2 2v16M5 11h9m0 3h2q1 0 1 1v2a2 2 0 0 0 4 0V8l-4-4m2 2v4h2',
    weigh: 'M4 4h16l2 16H2zM7 10q5-5 10 0m-5 3 3-5M9 17h6',
    gps: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 11v2m-1-1h2',
    search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0m12 5 6 6',
    moon: 'M20 15A9.2 9.2 0 0 1 9 3a9.2 9.2 0 1 0 11 12z',
    sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
    settings:
      'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0m5 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    pin: 'M20 10q0 5-8 12-8-7-8-12a8 8 0 1 1 16 0M9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    swap: 'M7 20V4l-4 4m4-4 4 4m6-4v16l-4-4m4 4 4-4',
    weather: 'M9 18H6a4 4 0 1 1 0-8 6 6 0 1 1 12 0 4 4 0 1 1 0 8h-2M12 14l-2 5h4l-2 4',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
  };
  const icon = (k) =>
    '<svg class="symbol ' +
    k +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[k] +
    '"/></svg>';
  const wrap = () => document.querySelector('.map-wrap');
  function reset() {
    clearRegion();
    window.dustinRoadFocus.closeCard();
    window.dustinRoadFocus.toolsToggle(false);
    $('state-overview').hidden = $('decision-routes').hidden = true;
    $('close-map-sheet').click();
    state.map.closePopup();
  }
  function places(items, category) {
    const panel = $('places-list');
    if (!panel) return;
    panel.hidden = !items.length;
    const list = panel.querySelector('section');
    list.replaceChildren();
    panel.querySelector('summary').textContent = items.length + ' locations · nearest first';
    for (const item of items.slice(0, 25)) {
      const row = document.createElement('button');
      row.type = 'button';
      row.innerHTML =
        icon(category) +
        '<span>' +
        esc(item.name) +
        '<small>' +
        esc(item.source) +
        '</small></span><b>' +
        (item.meters / 1609.34).toFixed(1) +
        ' mi</b>';
      row.onclick = () => {
        panel.open = false;
        state.map.setView([item.lat, item.lon], navigator.onLine ? 13 : 8);
        item.marker.openPopup();
      };
      const to = document.createElement('button');
      to.className = 'place-go';
      to.setAttribute('aria-label', 'Plan trip to ' + item.name);
      to.innerHTML = icon('plan');
      to.onclick = () => {
        panel.open = false;
        rememberPlace('destination-input', item);
        $('plan').click();
      };
      const line = document.createElement('div');
      line.append(row, to);
      list.append(line);
    }
  }
  function setup() {
    for (const id of ['explore', 'saved', 'reports', 'tools', 'plan'])
      $(id).insertAdjacentHTML('afterbegin', icon(id));
    $('theme-toggle').innerHTML = icon('sun') + icon('moon');
    $('settings-button').innerHTML = icon('settings');
    $('use-location').innerHTML = document.querySelector('.cockpit-gps').innerHTML = icon('gps');
    $('swap').innerHTML = icon('swap');
    $('swap').onclick = () => {
      const a = $('origin-input'),
        b = $('destination-input'),
        origin = selectedPlaces.get(a.id),
        destination = selectedPlaces.get(b.id);
      [a.value, b.value] = [b.value, a.value];
      selectedPlaces.set(a.id, destination);
      selectedPlaces.set(b.id, origin);
    };
    ['mpg', 'diesel'].forEach((id) => {
      try {
        $(id).value = localStorage.getItem('dustins-' + id) || '';
      } catch {}
      $(id).oninput = () => {
        updateFuel();
        try {
          localStorage.setItem('dustins-' + id, $(id).value);
        } catch {}
      };
    });
    $('explore').onclick = reset;
    document.querySelector('.brand').onclick = (e) => {
      e.preventDefault();
      reset();
      $('state-back').click();
    };
    $('plan').onclick = () => {
      $('focus-plan').click();
      $('map-sheet').scrollTop = 0;
    };
    $('reports').onclick = () => window.dustinTraffic.open();
    $('tools').onclick = () => {
      const open = $('road-tools-drawer').hidden;
      reset();
      window.dustinRoadFocus.toolsToggle(open);
    };

    $('route-form').addEventListener(
      'submit',
      () => {
        $('map-sheet').scrollTop = 0;
      },
      true,
    );
    document.querySelector('.button-arrow').innerHTML = icon('arrow');

    document.querySelector('#state-overview .road-panel-close').addEventListener('click', clearRegion);
    $('map-place-query').placeholder = 'City, ZIP, address or I-84';
    document.querySelector('.search-glass').innerHTML = icon('search');
    $('map-search-go').innerHTML = icon('arrow');
    $('map-search-go').setAttribute('aria-label', 'Search map');
    $('map-place-query').setAttribute('aria-label', 'Find a city, address, ZIP or interstate');
    $('map-search-form').addEventListener(
      'submit',
      () => {
        reset();
        window.dustinPlaces.clear();
      },
      true,
    );
    $('map-place-result').insertAdjacentHTML(
      'beforeend',
      '<button id="clear-place" aria-label="Dismiss place">×</button>',
    );
    $('clear-place').onclick = () => {
      $('map-place-query').value = '';
      $('map-place-query').dispatchEvent(new Event('input'));
      state.map.closePopup();
    };
    $('map-search-feedback').insertAdjacentHTML(
      'afterend',
      '<details id="places-list" hidden><summary></summary><small>Straight-line miles from map center · up to 25 nearest</small><section></section></details>',
    );
    document.querySelectorAll('[data-stop]').forEach((b) => {
      const key = b.dataset.stop;
      b.setAttribute('aria-label', b.textContent);
      b.innerHTML =
        icon(key) +
        '<span class="full">' +
        {
          stops: 'Truck stops',
          parking: 'Parking',
          rest: 'Rest areas',
          weigh: 'Weigh stations',
          fuel: 'Fuel',
        }[key] +
        '</span><span class="short">' +
        { stops: 'Stops', parking: 'Parking', rest: 'Rest', weigh: 'Weigh', fuel: 'Fuel' }[key] +
        '</span>';
      b.addEventListener(
        'click',
        () => {
          reset();
          $('places-list').open = false;
          $('map-place-result').hidden = true;
        },
        true,
      );
    });
    const check = $('road-check-center');
    check.innerHTML = icon('pin') + '<span>Check here<small>Weather &amp; road reports</small></span>';
    check.addEventListener('click', reset, true);
    wrap().append(check);
    $('road-tools-drawer').append(
      $('decision-alternatives'),
      $('map-road-count'),
      document.querySelector('.map-legend'),
    );
    $('road-tools-drawer').insertAdjacentHTML(
      'beforeend',
      '<p>Weather estimates only. Gray indicates missing data. The Census highway map is approximate. Zoom in for OpenStreetMap detail online.</p><small>Forecasts by <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Alerts by NWS</small>',
    );
    $('state-select').addEventListener('change', () => {
      window.dustinRoadFocus.toolsToggle(false);
      window.dustinRoadFocus.closeCard();
    });
    $('state-back').addEventListener('click', () => window.dustinRoadFocus.toolsToggle(false));
    $('road-focus-card').querySelector('details').before($('focus-alerts'), $('focus-events'));
    $('road-focus-card').querySelector('summary').textContent = 'Source and coverage';

    const results = $('route-results');
    const summary = $('road-summary');
    results.querySelector('.route-tools').after(summary, document.querySelector('.overview-grid'));
    results.querySelector('.route-stats').after($('route-options'));
    summary.querySelector('button').textContent = 'Read briefing';
    $('plan').addEventListener('click', () => {
      if (state.route) $('map-sheet').scrollTop = 0;
    });
    $('saved').onclick = () => {
      $('plan').click();
      if (!saved().length) {
        msg('No saved trips yet. Plan a route and choose Save trip.');
        $('route-message').scrollIntoView({ block: 'nearest' });
      } else $('saved-routes').scrollIntoView({ block: 'nearest' });
    };
    const review = document.createElement('div');
    review.id = 'trip-status';
    review.setAttribute('role', 'status');
    $('route-options').after(review);
    const edit = document.createElement('button');
    edit.className = 'text-button';
    edit.textContent = 'Edit trip';
    edit.type = 'button';
    edit.onclick = () => {
      $('origin-input').focus();
      $('route-form').scrollIntoView({ block: 'center' });
    };
    $('clear-route').before(edit);
    $('map-route-banner').querySelector('button').textContent = 'Review trip';
    $('map-route-banner').insertAdjacentHTML(
      'beforeend',
      '<button type="button" id="route-alts">Other routes</button>',
    );
    $('route-alts').onclick = () => $('decision-alternatives').click();
    const net = $('focus-network');
    document.querySelector('.topbar-right').prepend(net);
    const network = () => {
      net.textContent = navigator.onLine ? 'Online' : 'Offline';
      net.title = 'Device network status only';
    };
    for (const event of ['online', 'offline']) window.addEventListener(event, network);
    network();
    state.map.on('click', () => {
      $('close-map-sheet').click();
      $('places-list').open = false;
      $('map-place-result').hidden = true;
    });
    const zoom = document.querySelector('.leaflet-control-zoom');
    const group = document.createElement('div');
    group.className = 'map-buttons';
    group.append(document.querySelector('.cockpit-gps'), zoom);
    wrap().append(group);
    const mapHint = document.querySelector('.road-focus-hint');
    mapHint.innerHTML = icon('weather') + 'Tap a road for conditions';
    $('close-map-sheet').addEventListener('click', () => {
      if (state.route && innerWidth < 860 && document.activeElement === $('close-map-sheet')) {
        state.map.fitBounds(L.latLngBounds(state.route.rt.geometry.coordinates.map(([x, y]) => [y, x])), {
          paddingTopLeft: [34, 153],
          paddingBottomRight: [63, 158],
          maxZoom: 12,
        });
      }
    });
    // Keep a selected pin above the expanding phone sheet.
    const card = $('road-focus-card');
    new ResizeObserver(() => {
      const p = state.selectedPoint;
      if (!p || card.hidden || innerWidth >= 860) return;
      state.map.panInside([p.lat, p.lon], {
        paddingTopLeft: [34, 161],
        paddingBottomRight: [34, card.offsetHeight + 25],
        animate: false,
      });
    }).observe(card);
    const selection = () => {
      const id = !$('road-tools-drawer').hidden ? 'tools' : !$('map-sheet').hidden ? 'plan' : 'explore';
      for (const b of $('main-nav').children) b.classList.toggle('active', b.id === id);
    };
    const observer = new MutationObserver(selection);
    for (const id of ['road-tools-drawer', 'map-sheet'])
      observer.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
    selection();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) reset();
    });
  }
  document.addEventListener('DOMContentLoaded', setup);
  return { icon, places, reset };
})();
