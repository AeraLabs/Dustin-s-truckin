/* Pure trip calculations shared with the regression suite. Coordinates are [lon, lat]. */
const Trip = (() => {
  function meters(a, b) {
    const rad = Math.PI / 180;
    const s =
      Math.sin(((a[1] - b[1]) * rad) / 2) ** 2 +
      Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(((a[0] - b[0]) * rad) / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(Math.min(1, s)));
  }
  function sample(coords, km) {
    if (coords.length < 2) throw Error('No route geometry returned.');
    const lengths = [0];
    for (let i = 1; i < coords.length; i++) lengths.push(lengths[i - 1] + meters(coords[i - 1], coords[i]));
    if (!(lengths.at(-1) > 0)) throw Error('Choose two different locations.');
    const n = Math.min(19, Math.max(3, Math.ceil(km / 120.7) + 1));
    let end = 1;
    return Array.from({ length: n }, (_, i) => {
      const fraction = i / (n - 1),
        target = fraction * lengths.at(-1);
      while (end < coords.length - 1 && lengths[end] < target) end++;
      const a = coords[end - 1],
        b = coords[end],
        f = (target - lengths[end - 1]) / (lengths[end] - lengths[end - 1] || 1);
      return {
        lat: a[1] + (b[1] - a[1]) * f,
        lon: a[0] + (b[0] - a[0]) * f,
        fraction,
        distanceKm: km * fraction,
        end,
      };
    });
  }
  function segment(coords, a, b) {
    return [[a.lon, a.lat], ...coords.slice(a.end, b.end), [b.lon, b.lat]];
  }
  function at(p, duration) {
    const hours = (duration * p.fraction) / 3600,
      target = p.departure + hours * 36e5;
    const h = p.weather?.hourly;
    const missing = { hours, target, f: {}, available: false };
    if (!h?.time?.length || !Number.isFinite(target)) return missing;
    let idx = -1,
      delta = Infinity;
    h.time.forEach((t, i) => {
      const d = Math.abs(t * 1000 - target);
      if (d < delta) {
        delta = d;
        idx = i;
      }
    });
    if (delta > 1800000 || idx < 0) return missing;
    const f = Object.fromEntries(Object.keys(h).map((k) => [k, h[k]?.[idx]]));
    return { hours, target, f, available: complete(f) };
  }
  function complete(f) {
    return ['temperature_2m', 'weather_code', 'wind_speed_10m', 'wind_gusts_10m', 'visibility'].every((k) =>
      Number.isFinite(f?.[k]),
    );
  }
  function spread(points, count = 7) {
    if (points.length <= count) return points;
    return Array.from(
      { length: count },
      (_, i) => points[Math.round((i * (points.length - 1)) / (count - 1))],
    );
  }
  function duration(seconds) {
    const m = Math.round(seconds / 60);
    return Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
  }
  function fuel(miles, mpg, price) {
    if (!(mpg > 0 && price > 0 && Number.isFinite(mpg) && Number.isFinite(price))) return null;
    return { gallons: miles / mpg, cost: (miles / mpg) * price };
  }
  return { sample, segment, at, complete, spread, duration, fuel };
})();
if (typeof module === 'object') module.exports = Trip;
