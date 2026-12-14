/* Census reference atlas. Only street detail uses external tiles. */
const Atlas = (() => {
  const load = (name) => requestJson('./data/' + name + '.json', 20000);
  const places = load('places').catch(() => []);
  const geography = load('terrain').catch(() => ({}));
  const highways = load('highways')
    .then((rows) =>
      rows.map(([name, kind, offsets]) => {
        let x = 0,
          y = 0,
          minX = Infinity,
          maxX = -Infinity,
          minY = Infinity,
          maxY = -Infinity;
        const points = [];
        for (let i = 0; i < offsets.length; i += 2) {
          x += offsets[i];
          y += offsets[i + 1];
          minX = Math.min(x, minX);
          maxX = Math.max(x, maxX);
          minY = Math.min(y, minY);
          maxY = Math.max(y, maxY);
          points.push([x / 1e4, y / 1e4]);
        }
        return {
          name,
          kind,
          points,
          west: minX / 1e4,
          east: maxX / 1e4,
          south: minY / 1e4,
          north: maxY / 1e4,
        };
      }),
    )
    .catch(() => []);
  const clean = (q) =>
    q
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f.]/g, '')
      .replace(/[,\s]+/g, ' ')
      .trim();
  let index;
  async function find(q) {
    const rows = await places;
    if (!rows.length) return [];
    if (!index)
      index = rows.map(([city, code, lat, lon]) => {
        const region = Object.keys(stateAbbreviations).find((n) => stateAbbreviations[n] === code) || code;
        const key = clean(city);
        return {
          key,
          short: key + ' ' + code.toLowerCase(),
          full: key + ' ' + region.toLowerCase(),
          place: { name: city + ', ' + code, region, lat, lon },
        };
      });
    const text = clean(q),
      exact = [],
      prefix = [];
    for (const row of index) {
      if (row.key === text || row.short === text || row.full === text) exact.push(row.place);
      else if (prefix.length < 8 && (row.short.startsWith(text) || row.full.startsWith(text)))
        prefix.push(row.place);
    }
    return [...exact, ...prefix].slice(0, 8);
  }
  function intersects(r, b) {
    return (
      r.east >= b.getWest() && r.west <= b.getEast() && r.north >= b.getSouth() && r.south <= b.getNorth()
    );
  }
  async function nearby(p, radius) {
    const list = await highways,
      d = radius / 110000,
      dx = d / Math.max(0.05, Math.cos((p.lat * Math.PI) / 180));
    return list
      .filter(
        (r) => r.east >= p.lon - dx && r.west <= p.lon + dx && r.north >= p.lat - d && r.south <= p.lat + d,
      )
      .map((r) => ({
        tags: { name: r.name, highway: r.kind === 'I' ? 'motorway' : 'primary' },
        atlas: true,
        geometry: r.points.map(([lon, lat]) => ({ lat, lon })),
      }));
  }
  function view() {
    const width = innerWidth,
      height = innerHeight - 80;
    if (width < 740) return { lat: 43.47, lon: -115.4, zoom: 6.5 };
    return {
      lat: 39.05,
      lon: -96.4,
      zoom: Math.max(3.5, Math.floor(Math.log2(Math.min(width / 43, height / 24)) * 4) / 4),
    };
  }
  async function mount(map, tiles) {
    const [list, land, cities] = await Promise.all([highways, geography, places]);
    const pane = map.createPane('atlas');
    pane.style.zIndex = 150;
    pane.style.pointerEvents = 'none';
    const canvas = L.DomUtil.create('canvas', 'leaflet-zoom-hide', pane);
    const ctx = canvas.getContext('2d');
    const features = Object.fromEntries(
      Object.entries(land).map(([name, lines]) => [
        name,
        lines.map((points) => ({ points, ...extent(points) })),
      ]),
    );
    function extent(points) {
      let west = 180,
        south = 90,
        east = -180,
        north = -90;
      for (const [x, y] of points) {
        west = Math.min(west, x);
        east = Math.max(east, x);
        north = Math.max(north, y);
        south = Math.min(south, y);
      }
      return { west, south, east, north };
    }
    const shortcuts = cities.filter((c) => c[4] >= 1000 || c[1] === 'HI' || c[1] === 'AK');
    function draw() {
      const z = map.getZoom(),
        size = map.getSize(),
        ratio = Math.min(2, devicePixelRatio || 1);
      const pad = 90,
        w = size.x + pad * 2,
        h = size.y + pad * 2,
        corner = L.point(-pad, -pad);
      const origin = map.containerPointToLayerPoint(corner);
      L.DomUtil.setPosition(canvas, origin);
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.scale(ratio, ratio);
      const bounds = L.latLngBounds(
        map.containerPointToLatLng(corner),
        map.containerPointToLatLng([w - pad, h - pad]),
      );
      const world = map.options.crs.scale(z),
        offset = map.getPixelOrigin().add(origin);
      const px = (lon) => world * (lon / 360 + 0.5) - offset.x;
      const py = (lat) =>
        world * (0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)) - offset.y;
      const dark = document.documentElement.dataset.theme === 'dark';
      const color = (a, b) => (dark ? a : b);
      const sea = color('#0a1928', '#b3d9ec'),
        ground = color('#203144', '#f4f2e9');
      ctx.fillStyle = sea;
      ctx.fillRect(0, 0, w, h);
      function trace(lines, stroke, width, fill) {
        if (!lines) return;
        ctx.beginPath();
        for (const r of lines) {
          if (!intersects(r, bounds)) continue;
          const pts = r.points;
          ctx.moveTo(px(pts[0][0]), py(pts[0][1]));
          for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i][0]), py(pts[i][1]));
        }
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = width;
          ctx.stroke();
        }
      }
      trace(features.land, null, 0, ground);
      trace(features.rivers_lake_centerlines, color('#264969', '#a6d1e4'), z < 6 ? 0.9 : 1.8);
      trace(features.lakes, null, 0, sea);
      const roads = list.filter((r) => intersects(r, bounds));
      const major = roads.filter((r) => r.kind === 'I');
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const weight = Math.max(1.1, Math.min(6, (z - 3) * 0.65));
      trace(features.secondary, color('#394e65', '#ddd8c8'), z < 5 ? 0.58 : z < 6 ? 0.82 : 1.3);
      trace(roads, color('#455a71', '#d5c9b4'), weight * 0.88);
      trace(major, color('#172333', '#fff'), weight + 1.5);
      trace(major, color('#718eae', '#e6a353'), weight);
      const boxes = [];
      function reserve(x, y, W, H) {
        if (
          x < 0 ||
          x > w ||
          y < 0 ||
          y > h ||
          boxes.some((b) => Math.abs(x - b.x) * 2 < W + b.W && Math.abs(y - b.y) * 2 < H + b.H)
        )
          return false;
        boxes.push({ x, y, W, H });
        return true;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const text = (str, x, y, ink, border = ground) => {
        ctx.strokeStyle = border;
        ctx.lineWidth = 3.6;
        ctx.strokeText(str, x, y);
        ctx.fillStyle = ink;
        ctx.fillText(str, x, y);
      };
      function cityLabels(large) {
        const cutoff =
          z < 4.5 ? 400000 : z < 5.5 ? 150000 : z < 6.25 ? 55000 : z < 7.5 ? 6500 : z < 8.5 ? 3000 : 1000;
        for (const [name, code, lat, lon, pop] of shortcuts) {
          if (name.length > 26 || (pop < cutoff && !(code === 'HI' && z > 6))) continue;
          const x = px(lon),
            y = py(lat);
          if (x < 0 || x > w || y < 0 || y > h) continue;
          const important = pop >= Math.max(600000, cutoff * 2);
          if (important !== large) continue;
          ctx.font = large ? 'bold 14px Arial' : '600 12px Arial';
          const width = ctx.measureText(name).width;
          const dy = reserve(x, y - 6, width + 16, 34) ? -14 : reserve(x, y + 6, width + 16, 32) ? 15 : null;
          if (dy === null) continue;
          ctx.fillStyle = color('#e2ecf7', '#45546b');
          ctx.strokeStyle = ground;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, large ? 3.6 : 2.7, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fill();
          text(name, x, y + dy, large ? color('#ffffff', '#142539') : color('#d1dfed', '#34465d'));
        }
      }
      cityLabels(true);
      // Keep the same interstate number from repeating at every junction.
      const shields = [];
      for (const r of major.sort((a, b) => b.points.length - a.points.length)) {
        const match = /^I-(\d{1,3}[A-Z]?)$/.exec(r.name);
        if (!match || (z < 7 && match[1].length > 2)) continue;
        for (const f of [0.5, 0.25, 0.75, 0.125, 0.875]) {
          const [lon, lat] = r.points[Math.floor(r.points.length * f)];
          const x = px(lon),
            y = py(lat),
            n = match[1];
          if (
            shields.some((s) => Math.hypot(x - s.x, y - s.y) < (s.n === n ? 230 : 86)) ||
            !reserve(x, y, 44, 38)
          )
            continue;
          shields.push({ n, x, y });
          ctx.save();
          ctx.translate(x, y);
          ctx.scale(n.length > 2 ? 1.2 : 1, 1);
          ctx.beginPath();
          ctx.moveTo(-11, -8);
          ctx.lineTo(0, -10);
          ctx.lineTo(11, -8);
          ctx.quadraticCurveTo(13, 7, 0, 11);
          ctx.quadraticCurveTo(-13, 7, -11, -8);
          ctx.closePath();
          ctx.fillStyle = '#24559a';
          ctx.fill();
          ctx.strokeStyle = '#d1dbea';
          ctx.lineWidth = 1.15;
          ctx.stroke();
          ctx.clip();
          ctx.fillStyle = '#dc5156';
          ctx.fillRect(-11, -10, 22, 5.8);
          ctx.font = 'bold 10px Arial';
          ctx.fillStyle = 'white';
          ctx.fillText(n, 0, 2, 18);
          ctx.restore();
        }
      }
      cityLabels(false);
      ctx.font = 'bold 11px Arial';
      for (const f of state.stateFeatures) {
        const [lon, lat] = f.properties.center;
        const x = px(lon),
          y = py(lat);
        if (reserve(x, y, 46, 28))
          text(stateAbbreviations[f.properties.name].split('').join(' '), x, y, color('#90aac3', '#778188'));
      }
    }
    map.on('moveend resize', draw);
    map.on('move', L.Util.throttle(draw, 110));
    new MutationObserver(draw).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    draw();
    map.attributionControl.setPrefix(false);
    map.attributionControl.addAttribution('US Census 2024 · Natural Earth');
    if (!list.length || !land.land) {
      tiles.options.minZoom = 0;
      tiles.redraw();
      toast('Reference map incomplete. Reconnect and reload.');
    }
  }
  function interstate(text) {
    const match = text.trim().match(/^(?:i|interstate)[ -]?(\d{1,3}[a-z]?)$/i);
    return match ? 'I-' + match[1].toUpperCase() : null;
  }
  async function corridor(name, from) {
    const matches = (await highways).filter((r) => r.name === name);
    let closest = null,
      meters = Infinity;
    for (const r of matches) {
      const d = window.dustinDecision.lineDistance({ lat: from.lat, lon: from.lng }, r.points);
      if (d < meters) {
        meters = d;
        closest = r;
      }
    }
    return { matches, closest };
  }
  return { mount, find, nearby, view, interstate, corridor };
})();
