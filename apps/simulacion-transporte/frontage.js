import lots from "./lots.json" with { type: "json" };
import { roads, locate } from "./network.js";

// Distances are in 100 m map units. Signed setback encodes the street side.
export const blocks = new Map();
for (const [i, values] of lots.entries()) {
  const r = roads[i];
  r.doors = [];
  const sides = [[], []];
  for (let j = 0; j < values.length; j += 5) {
    const d = values[j] / 1000,
      front = values[j + 1] / 1000,
      depth = values[j + 2] / 1000,
      width = values[j + 3] / 1000;
    const side = Math.sign(front);
    const p = locate(r, d, front + (side * depth) / 2);
    const lot = {
      ...p,
      d,
      side,
      front,
      depth,
      width,
      height: Math.min(3.4, Math.max(0.11, values[j + 4] * 0.024)),
    };
    r.doors.push(lot);
    sides[side > 0 ? 1 : 0].push(lot);
  }
  for (const lots of sides)
    for (const lot of joinFronts(lots)) {
      const key = Math.floor(lot.x / 5) + "," + Math.floor(lot.z / 5);
      if (!blocks.has(key)) blocks.set(key, []);
      blocks.get(key).push(lot);
    }
}

// buildings.py reserva 1,2 m entre muestras consecutivas de la misma vereda.
// El redondeo a decímetros puede sumar otros 10 cm. Las puertas se conservan.
export function joinFronts(lots) {
  const out = [];
  let prev;
  for (const lot of lots) {
    const last = out.at(-1);
    const gap = prev ? lot.d - prev.d - (lot.width + prev.width) / 2 : Infinity;
    if (
      last &&
      gap >= -0.001 &&
      gap <= 0.01301 &&
      lot.front === prev.front &&
      lot.depth === prev.depth &&
      lot.height === prev.height &&
      lot.width === prev.width &&
      Math.abs(lot.angle - last.angle) < 0.001
    ) {
      const dx = lot.x - last.x,
        dz = lot.z - last.z;
      const sin = Math.sin(last.angle),
        cos = Math.cos(last.angle);
      const along = dx * sin + dz * cos;
      if (
        Math.abs(dx * cos - dz * sin) < 0.001 &&
        Math.abs(along - (last.width + lot.width) / 2 - gap) < 0.001
      ) {
        const extra = along + (lot.width - last.width) / 2;
        last.x += (sin * extra) / 2;
        last.z += (cos * extra) / 2;
        last.width += extra;
        prev = lot;
        continue;
      }
    }
    out.push({ ...lot });
    prev = lot;
  }
  return out;
}
export function doorNear(r, d, side = 0) {
  let l = 0,
    h = r.doors.length;
  while (l < h) {
    const mid = (l + h) >> 1;
    if (r.doors[mid].d < d) l = mid + 1;
    else h = mid;
  }
  let choice,
    cost = Infinity;
  for (let i = Math.max(0, l - 12); i < Math.min(l + 12, r.doors.length); i++) {
    const lot = r.doors[i],
      score = Math.abs(lot.d - d) + (side && lot.side !== side ? 0.65 : 0);
    if (score < cost) {
      cost = score;
      choice = lot;
    }
  }
  return choice;
}
