// Shared by the visible simulation and the heatmap worker.
const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
export function locate(r, d, offset = 0, out = {}) {
  let lo = 1,
    hi = r.ends.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (r.ends[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  const [x, z] = r.points[lo - 1],
    [a, b] = r.points[lo],
    len = r.ends[lo] - r.ends[lo - 1] || 1;
  const t = (d - r.ends[lo - 1]) / len;
  out.x = x + (a - x) * t + ((b - z) * offset) / len;
  out.z = z + (b - z) * t - ((a - x) * offset) / len;
  out.angle = Math.atan2(a - x, b - z);
  return out;
}
export function enter(a, door, sidewalk, p, road = a.r) {
  const delta =
    door.front + door.side * Math.min(0.085, door.depth * 0.6) - sidewalk;
  locate(road, door.d, sidewalk + delta * p, a);
  a.angle += Math.PI / 2;
  a.destination = door;
  a.inside = p >= 1;
  a.entry = p;
}
export function sampleStreet(a, elapsed, reverse) {
  const origin = reverse ? a.last : a.first;
  const destination = reverse ? a.first : a.last;
  const offset =
    a.m === 3 ? destination.side * 0.115 : (reverse ? -1 : 1) * 0.044;
  a.inside = false;
  a.entry = 0;
  if (elapsed < a.approach) enter(a, origin, offset, 1 - elapsed / a.approach);
  else if (elapsed >= a.duration - a.approach)
    enter(
      a,
      destination,
      offset,
      clamp(1 - (a.duration - elapsed) / a.approach, 0, 1),
    );
  else {
    const p = (elapsed - a.approach) / (a.duration - 2 * a.approach);
    locate(a.r, origin.d + (destination.d - origin.d) * p, offset, a);
  }
  a.destination = destination;
  a.phase =
    elapsed < a.approach
      ? "Saliendo"
      : a.entry
        ? a.m === 3
          ? "Entrando al edificio"
          : "Entrando al garaje"
        : null;
  a.reverse = reverse;
  a.elapsed = elapsed;
}
export function streetActive(a, t, demand) {
  const daytime = t > 420 && t < 1170;
  const f = 0.12 + 0.75 * demand + (daytime ? 0.12 : 0);
  return (
    a.threshold <
    f * (a.m === 3 ? 0.72 + (daytime ? 1.45 : 0.25) * a.r.central : 1)
  );
}
