import { Vector3 } from "three";

// Project a uniform incident flow onto the free cells with zero normal
// flux at solid faces. Solve for the three unit directions together.
const N = 68,
  plane = N * N,
  count = N * plane,
  h = 0.095,
  mid = N / 2;
const steps = [1, N, plane];
export function voxelize(object, N, h) {
  const plane = N * N,
    count = plane * N,
    mid = N / 2;
  const solid = new Uint8Array(count);
  const a = new Vector3(),
    b = a.clone(),
    c = a.clone(),
    p = a.clone();
  let budget = 4000000;
  object.traverseVisible((m) => {
    if (!m.isMesh) return;
    const g = m.geometry,
      pos = g.attributes.position;
    function vertex(v, i) {
      v.fromBufferAttribute(pos, g.index ? g.index.getX(i) : i)
        .applyMatrix4(m.matrixWorld)
        .multiplyScalar(1 / h)
        .addScalar(mid);
    }
    for (let i = 0; i < (g.index || pos).count; i += 3) {
      vertex(a, i);
      vertex(b, i + 1);
      vertex(c, i + 2);
      const n = Math.ceil(
        1.65 * Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)),
      );
      if (!n) continue;
      budget -= ((n + 1) * (n + 2)) / 2;
      if (budget < 0)
        throw Error("Malla muy compleja. Simplificala en Blender.");
      b.sub(a);
      c.sub(a);
      for (let j = 0; j <= n; j++)
        for (let k = 0; k <= n - j; k++) {
          p.copy(a)
            .addScaledVector(b, j / n)
            .addScaledVector(c, k / n);
          solid[
            Math.round(p.x) + N * Math.round(p.y) + plane * Math.round(p.z)
          ] = 1;
        }
    }
  });
  return solid;
}
export function field(object) {
  const solid = voxelize(object, N, h);
  const cells = [],
    rhs = new Int8Array(count * 3),
    inverse = new Float32Array(count);
  for (let z = 1; z < N - 1; z++)
    for (let y = 1; y < N - 1; y++)
      for (let x = 1; x < N - 1; x++) {
        const i = x + y * N + z * plane;
        if (solid[i]) continue;
        let degree = 6;
        for (let d = 0; d < 3; d++) {
          const s = steps[d];
          rhs[3 * i + d] = solid[i + s] - solid[i - s];
          degree -= solid[i + s] + solid[i - s];
        }
        if (degree) {
          inverse[i] = 1 / degree;
          cells.push(i);
        }
      }
  const pressure = new Float32Array(count * 3);
  for (let pass = 0; pass < 80; pass++) {
    for (let j = 0; j < cells.length; j++) {
      const i = cells[j],
        inv = inverse[i];
      for (let k = i * 3; k < i * 3 + 3; k++) {
        const sum =
          pressure[k - 3] +
          pressure[k + 3] +
          pressure[k - N * 3] +
          pressure[k + N * 3] +
          pressure[k - plane * 3] +
          pressure[k + plane * 3];
        pressure[k] += 1.78 * ((sum + rhs[k]) * inv - pressure[k]);
      }
    }
  }
  const data = new Float32Array(count * 3);
  function orient(dir) {
    const scalar = (i) =>
      pressure[3 * i] * dir.x +
      pressure[3 * i + 1] * dir.y +
      pressure[3 * i + 2] * dir.z;
    const u = dir.toArray();
    for (const i of cells) {
      for (let d = 0; d < 3; d++) {
        const s = steps[d];
        data[3 * i + d] =
          0.5 *
          ((solid[i + s] ? 0 : u[d] + scalar(i) - scalar(i + s)) +
            (solid[i - s] ? 0 : u[d] + scalar(i - s) - scalar(i)));
      }
    }
  }
  function sample(point, dir, out) {
    const x = mid + point.x / h,
      y = mid + point.y / h,
      z = mid + point.z / h;
    if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) > 2.9)
      return out.copy(dir);
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z);
    out.set(0, 0, 0);
    for (let a = 0; a <= 1; a++)
      for (let b = 0; b <= 1; b++)
        for (let c = 0; c <= 1; c++) {
          const w =
            (a ? x - i : 1 - x + i) *
            (b ? y - j : 1 - y + j) *
            (c ? z - k : 1 - z + k);
          const t = 3 * (i + a + N * (j + b) + plane * (k + c));
          out.x += data[t] * w;
          out.y += data[t + 1] * w;
          out.z += data[t + 2] * w;
        }
    return out;
  }
  return { orient, sample };
}
