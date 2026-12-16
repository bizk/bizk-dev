import entries from "./entries.json" with { type: "json" };
import { corridors, locate, route } from "./network.js";
import stations from "./stations.json" with { type: "json" };
const sum = (a) => a.reduce((a, b) => a + b, 0);
const bins = (fn) => Array.from({ length: 96 }, (_, i) => fn(i));
export const stops = [];
const subte = bins(() => 0);
function addStop(line, x, z, ins) {
  const stop = {
    mode: line === "Bus" ? 1 : 2,
    line,
    x,
    z,
    ins,
    outs: bins(() => 0),
  };
  stops.push(stop);
  return stop;
}
for (const [line, list] of Object.entries(stations)) {
  const group = list.map(([, x, z], i) => {
    const ins = entries.counts[line][i].map((n) => n / entries.days);
    ins.forEach((n, b) => (subte[b] += n));
    return addStop(line, x, z, ins);
  });
  // Estimate destinations from opposite-peak entries on this line.
  group.forEach((origin, i) =>
    origin.ins.forEach((n, b) => {
      if (!n) return;
      const weights = group.map((dest, j) =>
        i === j ? 0 : sum(dest.ins) * 0.002 + dest.ins[(196 - b) % 96],
      );
      const total = sum(weights);
      group.forEach((dest, j) => {
        const delay = Math.max(1, Math.round(Math.abs(i - j) / 7));
        dest.outs[(b + delay) % 96] += (n * weights[j]) / total;
      });
    }),
  );
}
export const profile = subte.map((n) => n / Math.max(...subte));
// Representative corridors only. Spread the DF weekday total by corridor
// length, using the Subte profile plus a small overnight service baseline.
export const routes = corridors;
const totalLength = sum(routes.map((r) => r.length));
const daily = profile.map((n) => n + 0.034);
for (const r of routes) {
  const n = Math.max(2, Math.round(r.length / 4));
  const ins = daily.map(
    (x) => (((883000 * x) / sum(daily)) * r.length) / totalLength / n,
  );
  r.stations = [];
  for (let j = 0; j < n; j++) {
    const d = (j * r.length) / (n - 1);
    const { x, z } = locate(r, d);
    const stop = addStop("Bus", x, z, ins);
    stop.outs = bins((i) => ins[(i + 94) % 96]);
    stop.d = d;
    r.stations.push(stop);
  }
}

import networks from "./services.json" with { type: "json" };
// Demanda estimada por sentido a partir de la oferta y el perfil del subte.
export const services = networks.map(({ mode, name, points, calls }) => {
  const r = route(name, points);
  r.key = name;
  r.mode = mode;
  r.capacity = mode === 4 ? 120 : 1500;
  r.headway = mode === 4 ? 6 : 12;
  const weights = calls.map((_, i) =>
    i === 0 || i === calls.length - 1 ? 3 : 1,
  );
  r.stations = calls.map(([label, index], i) => {
    const [x, z] = points[index];
    const ins = profile.map((v, b) =>
      b >= 20 && b < 95
        ? ((((0.07 + v) * r.capacity * 2 * 15) / r.headway) * weights[i]) /
          sum(weights)
        : 0,
    );
    const stop = addStop(name, x, z, ins);
    return Object.assign(stop, {
      mode,
      name: label,
      d: r.ends[index],
      outs: bins((b) => (b >= 20 && b < 95 ? ins[Math.max(20, b - 1)] : 0)),
    });
  });
  // Conservar el total diario al desplazar las bajadas un intervalo.
  for (const s of r.stations) {
    s.outs[20] = 0;
    s.outs[94] += s.ins[94];
  }
  return r;
});
