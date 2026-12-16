import { sampleStreet, streetActive } from "./street-motion.js";

// One cell per 100 m. The original 16 pixel radius at 3 px/cell is ~533 m.
// Accumulate coverage directly, avoiding canvas draws and pixel readbacks.
const radius = 16 / 3;
const density = new Float32Array(256 * 256);
let people, stops, profile;
function stamp(x, z, opacity) {
  const cx = x + 144 - 0.5,
    cy = z + 108 - 0.5;
  for (let j = Math.ceil(cy - radius); j <= cy + radius; j++) {
    const dy2 = (j - cy) ** 2;
    for (let i = Math.ceil(cx - radius); i <= cx + radius; i++) {
      const d2 = dy2 + (i - cx) ** 2;
      if (d2 >= radius * radius) continue;
      const index = j * 256 + i;
      density[index] +=
        (1 - density[index]) * opacity * (1 - Math.sqrt(d2) / radius);
    }
  }
}
self.onmessage = ({ data }) => {
  if (data.people) {
    people = data.people;
    stops = data.stops;
    profile = data.profile;
    return;
  }
  const { minute, pixels } = data,
    bin = Math.floor(minute / 15);
  density.fill(0);
  for (const p of people) {
    if (!streetActive(p, minute, profile[bin])) continue;
    const cycle = Math.floor((minute + p.offset) / p.duration);
    sampleStreet(p, minute + p.offset - cycle * p.duration, !!(cycle % 2));
    stamp(p.x, p.z, 0.035);
  }
  for (const s of stops)
    stamp(s.x, s.z, Math.min(0.9, (s.ins[bin] + s.outs[bin]) / 1400));
  for (let i = 0; i < density.length; i++)
    pixels[i] = Math.round(255 * density[i]);
  self.postMessage({ minute, pixels }, [pixels.buffer]);
};
