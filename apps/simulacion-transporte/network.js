import lots from "./lots.json" with { type: "json" };
import data from "./roads.json" with { type: "json" };
// Residents/km² by comuna, 2022 census, table C.1.
const density = [
  0, 12584, 25648, 30735, 10579, 29174, 29637, 17372, 9168, 10243, 13669, 14491,
  15217, 18045, 15690, 13746,
];
export function route(name, points, kind = 1, comuna = 1) {
  const ends = [0];
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i],
      [a, b] = points[i - 1];
    ends.push(ends[i - 1] + Math.hypot(x - a, z - b));
  }
  return {
    name,
    kind,
    points,
    ends,
    length: ends.at(-1),
    density: density[comuna],
  };
}
export const roads = data
  .map(([name, k, c, p]) => route(name, p, k, c))
  .filter((r) => r.length > 0.02);
export { locate } from "./street-motion.js";
const names = new Set();
export const corridors = roads
  .filter((r, i) => r.kind === 2 && lots[i].length >= 120)
  .sort((a, b) => b.length - a.length)
  .filter((r) => {
    if (names.has(r.name)) return false;
    names.add(r.name);
    return true;
  })
  .slice(0, 31);
