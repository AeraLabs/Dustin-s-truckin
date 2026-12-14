const test = require('node:test'),
  assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const Trip = require('../trip.js');
const coords = [
  [0, 0],
  [0.01, 0],
  [0.012, 0],
  [0.03, 0],
  [2, 0],
];
test('equidistant checkpoints interpolate in long segments, independent of vertex density', () => {
  const points = Trip.sample(coords, 222);
  assert.equal(points.length, 3);
  assert.ok(Math.abs(points[1].lon - 1) < 1e-8);
  assert.equal(points[1].distanceKm, 111);
  assert.deepEqual(Trip.segment(coords, points[0], points[1]).slice(0, 4), coords.slice(0, 4));
  assert.deepEqual(Trip.segment(coords, points[1], points[2]).at(-1), [2, 0]);
  assert.throws(() =>
    Trip.sample(
      [
        [1, 1],
        [1, 1],
      ],
      0,
    ),
  );
});
test('sampling long trips includes both ends in the bounded NWS set', () => {
  const all = Trip.sample(coords, 4900);
  assert.equal(all.length, 19);
  const queries = Trip.spread(all);
  assert.equal(queries.length, 7);
  assert.equal(queries[0].fraction, 0);
  assert.equal(queries.at(-1).fraction, 1);
  assert.ok(queries[3].fraction === 0.5);
});
test('forecast selection uses absolute departure epoch, ignores device zone and rejects missing hours', () => {
  const departure = Date.parse('2026-11-01T01:00:00-06:00');
  const p = {
    departure,
    fraction: 0.5,
    weather: {
      hourly: {
        time: [departure / 1000, departure / 1000 + 3600],
        temperature_2m: [22, 0],
        weather_code: [0, 71],
        wind_speed_10m: [0, 3],
        wind_gusts_10m: [2, 15],
        visibility: [5000, 3000],
      },
    },
  };
  const hit = Trip.at(p, 7200);
  assert.equal(hit.target, Date.parse('2026-11-01T01:00:00-07:00'));
  assert.equal(hit.f.temperature_2m, 0);
  assert.equal(hit.available, true);
  assert.equal(Trip.at(p, 14400).available, false);
  p.weather.hourly.visibility[1] = null;
  assert.equal(Trip.at(p, 7200).available, false);
  assert.equal(Trip.at({ departure, fraction: 0 }, 3600).available, false);
});
test('rounded duration carries minutes and fuel uses user input only', () => {
  assert.equal(Trip.duration(7199), '2h 0m');
  assert.deepEqual(Trip.fuel(600, 6, 4.25), { gallons: 100, cost: 425 });
  assert.equal(Trip.fuel(300, 0, 4.3), null);
  assert.equal(Trip.fuel(300, 7, NaN), null);
});
test('bundled atlas contains 50 states, local city lookup and I-84 geometry without any provider', async () => {
  const ctx = vm.createContext({
    requestJson: (path) => Promise.resolve(JSON.parse(readFileSync(path))),
    stateAbbreviations: { Idaho: 'ID', Oregon: 'OR' },
  });
  vm.runInContext(readFileSync('atlas.js', 'utf8') + ';globalThis.atlas=Atlas', ctx);
  const states = JSON.parse(readFileSync('data/states.json')).features;
  assert.equal(states.length, 50);
  assert.equal((await ctx.atlas.find('Boise ID'))[0].region, 'Idaho');
  assert.equal((await ctx.atlas.find('Twin Falls, Idaho'))[0].name, 'Twin Falls, ID');
  assert.ok((await ctx.atlas.nearby({ lat: 43.58, lon: -116.25 }, 5000)).some((r) => r.tags.name === 'I-84'));
});
test('route corridor checks crossing lines and separates distant multipart events', () => {
  const window = { dustinDecision: require('../road-decision.js') };
  vm.runInNewContext(readFileSync('traffic-sources.js', 'utf8'), {
    window,
    document: { readyState: 'loading', addEventListener() {} },
  });
  const hits = window.dustinTraffic.corridorIndex([
    [-117, 43],
    [-115, 43],
  ]);
  assert.ok(hits({ type: 'Point', coordinates: [-116, 43.006] }));
  assert.ok(!hits({ type: 'Point', coordinates: [-116, 43.02] }));
  assert.ok(
    hits({
      type: 'LineString',
      coordinates: [
        [-116, 42],
        [-116, 44],
      ],
    }),
  );
  assert.ok(
    !hits({
      type: 'MultiLineString',
      coordinates: [
        [
          [-116, 42],
          [-116, 42.9],
        ],
        [
          [-116, 43.1],
          [-116, 44],
        ],
      ],
    }),
  );
});
test('offline shell contains real files, including the local atlas and optional command UI', () => {
  const ctx = vm.createContext({ self: { addEventListener() {} } });
  vm.runInContext(readFileSync('sw.js', 'utf8') + ';globalThis.assets=CORE;', ctx);
  for (const path of ctx.assets)
    if (path !== './') assert.ok(readFileSync(path.split('?')[0]).length > 0, path);
  for (const name of ['places', 'terrain', 'states', 'highways'])
    assert.ok(ctx.assets.includes('./data/' + name + '.json'));
  assert.ok(ctx.assets.includes('./experiments/copilot/commands.js'));
  assert.ok(!ctx.assets.some((path) => path.includes('/roads/') || path.startsWith('http')));
});
