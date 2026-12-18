import { voxelize } from "./field.js";

// Staggered grid. u[d][i] is the velocity across the positive d face of i.
// The outer shell supplies ambient wind, solid faces have zero normal flux.
const n = 36,
  plane = n * n,
  count = plane * n,
  h = 0.18,
  mid = n / 2;
const stride = [1, n, plane];
const buffers = () => stride.map(() => new Float32Array(count));
function sample(f, x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    a = i + j * n + k * plane;
  x -= i;
  y -= j;
  z -= k;
  const b = a + plane;
  return (
    (1 - z) *
      ((1 - y) * ((1 - x) * f[a] + x * f[a + 1]) +
        y * ((1 - x) * f[a + n] + x * f[a + n + 1])) +
    z *
      ((1 - y) * ((1 - x) * f[b] + x * f[b + 1]) +
        y * ((1 - x) * f[b + n] + x * f[b + n + 1]))
  );
}

export function solver(object) {
  const solid = voxelize(object, n, h);
  let u = buffers(),
    next = buffers();
  const open = stride.map(() => new Uint8Array(count));
  const cells = [],
    boundary = [],
    inv = new Float32Array(count);
  const pressure = new Float32Array(count),
    div = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    if (solid[i]) continue;
    for (let d = 0; d < 3; d++) open[d][i] = solid[i + stride[d]] ? 0 : 1;
    const x = i % n,
      y = Math.floor(i / n) % n,
      z = Math.floor(i / plane);
    if (Math.min(x, y, z, n - 1 - x, n - 1 - y, n - 1 - z) < 2) {
      boundary.push(i);
      continue;
    }
    let degree = 6;
    for (const s of stride) degree -= solid[i + s] + solid[i - s];
    if (degree) {
      cells.push(i);
      inv[i] = 1 / degree;
    }
  }
  function project(iterations) {
    const [x, y, z] = u,
      [ox, oy, oz] = open,
      p = pressure;
    for (const i of cells)
      div[i] = x[i] - x[i - 1] + y[i] - y[i - n] + z[i] - z[i - plane];
    p.fill(0);
    for (let pass = 0; pass < iterations; pass++)
      for (let k = 0; k < cells.length; k++) {
        const i = cells[k];
        const sum =
          p[i - 1] +
          p[i + 1] +
          p[i - n] +
          p[i + n] +
          p[i - plane] +
          p[i + plane];
        p[i] += 1.55 * ((sum - div[i]) * inv[i] - p[i]);
      }
    for (const i of cells) {
      x[i] += ox[i] * (p[i] - p[i + 1]);
      y[i] += oy[i] * (p[i] - p[i + n]);
      z[i] += oz[i] * (p[i] - p[i + plane]);
    }
  }
  function initialize(dir) {
    const v = dir.toArray();
    for (let d = 0; d < 3; d++)
      for (let i = 0; i < count; i++) u[d][i] = open[d][i] * v[d];
    project(40);
  }
  function advance(dir, dt) {
    const clamp = (t) => Math.max(-1, Math.min(1, t * dt));
    const v = dir.toArray();
    for (let d = 0; d < 3; d++) {
      const s = stride[d],
        f = u[d],
        out = next[d];
      for (const i of boundary) out[i] = v[d];
      for (const i of cells) {
        if (!open[d][i]) continue;
        // Interpolate the other two components at this face, then backtrace.
        const x =
          d === 0
            ? f[i]
            : (u[0][i] + u[0][i - 1] + u[0][i + s] + u[0][i + s - 1]) * 0.25;
        const y =
          d === 1
            ? f[i]
            : (u[1][i] + u[1][i - n] + u[1][i + s] + u[1][i + s - n]) * 0.25;
        const z =
          d === 2
            ? f[i]
            : (u[2][i] + u[2][i - plane] + u[2][i + s] + u[2][i + s - plane]) *
              0.25;

        out[i] = sample(
          f,
          (i % n) - clamp(x),
          (Math.floor(i / n) % n) - clamp(y),
          Math.floor(i / plane) - clamp(z),
        );
      }
    }
    [u, next] = [next, u];
    project(10);
  }
  function velocity(point, dir, out) {
    const x = point.x / h + mid,
      y = point.y / h + mid,
      z = point.z / h + mid;
    if (Math.min(x, y, z, n - 1 - x, n - 1 - y, n - 1 - z) < 1)
      return out.copy(dir);
    if (solid[Math.round(x) + n * Math.round(y) + plane * Math.round(z)])
      return out.set(0, 0, 0);
    return out.set(
      sample(u[0], x - 0.5, y, z),
      sample(u[1], x, y - 0.5, z),
      sample(u[2], x, y, z - 0.5),
    );
  }
  return { initialize, advance, velocity };
}

export function createFluid() {
  let grid,
    lastObject,
    accumulator = 0;
  function reset(object, dir) {
    if (lastObject !== object) {
      grid = solver(object);
      lastObject = object;
    }
    grid.initialize(dir);
    accumulator = 0;
  }
  function step(dir, distance) {
    accumulator += distance / h;
    if (accumulator < 0.32) return false;
    const steps = Math.min(3, Math.ceil(accumulator / 0.8));
    for (let j = 0; j < steps; j++)
      grid.advance(dir, Math.min(0.8, accumulator / steps));
    accumulator = 0;
    return true;
  }
  return {
    reset,
    step,
    sample: (point, dir, out) => grid.velocity(point, dir, out),
  };
}
