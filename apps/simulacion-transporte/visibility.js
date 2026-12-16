import * as T from "three";

// Geometría estática en coordenadas del mapa. Se conserva el orden original
// de los índices para no cambiar la mezcla de las capas transparentes.
export function cameraGeometry(object) {
  const geometry = object.geometry;
  const position = geometry.attributes.position;
  const stride = object.isLineSegments ? 2 : 3;
  const original =
    geometry.index?.array ||
    Uint32Array.from({ length: position.count }, (_, i) => i);
  const index = new T.BufferAttribute(original.slice(), 1).setUsage(
    T.DynamicDrawUsage,
  );
  geometry.setIndex(index);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const codes = new Uint8Array(position.count);
  const pad = geometry.type === "TubeGeometry" ? geometry.parameters.radius : 0;
  // Sustituye el descarte por esfera de Three, que ignora el recorte de los paneles.
  object.frustumCulled = false;
  let full = true;
  return (frustum, scale) => {
    const margin = pad * (scale - 1);
    let mask = 0;
    for (let k = 0; k < 6; k++) {
      const { normal: n, constant: c } = frustum.planes[k];
      const lo =
        n.x * (n.x < 0 ? box.max.x : box.min.x) +
        n.y * (n.y < 0 ? box.max.y : box.min.y) +
        n.z * (n.z < 0 ? box.max.z : box.min.z);
      const hi =
        n.x * (n.x < 0 ? box.min.x : box.max.x) +
        n.y * (n.y < 0 ? box.min.y : box.max.y) +
        n.z * (n.z < 0 ? box.min.z : box.max.z);
      if (hi + c < -margin) {
        object.visible = false;
        return;
      }
      if (lo + c < -margin) mask |= 1 << k;
    }
    object.visible = true;
    if (!mask && full) return;
    let count = 0;
    if (!mask) {
      index.array.set(original);
      count = original.length;
    } else {
      // Un tramo que cruza el cuadro sigue visible incluso con los dos extremos fuera.
      codes.fill(0);
      const vertices = position.array;
      for (let k = 0; k < 6; k++) {
        const bit = 1 << k;
        if (!(mask & bit)) continue;
        const { normal: n, constant: c } = frustum.planes[k];
        for (let i = 0, j = 0; i < codes.length; i++, j += 3)
          if (
            vertices[j] * n.x +
              vertices[j + 1] * n.y +
              vertices[j + 2] * n.z +
              c <
            -margin
          )
            codes[i] |= bit;
      }
      for (let i = 0; i < original.length; i += stride) {
        const a = original[i],
          b = original[i + 1],
          c = original[i + 2];
        if (codes[a] & codes[b] & (stride === 2 ? 63 : codes[c])) continue;
        index.array[count++] = a;
        index.array[count++] = b;
        if (stride === 3) index.array[count++] = c;
      }
    }
    full = count === original.length;
    object.visible = count > 0;
    geometry.setDrawRange(0, count);
    if (count) {
      index.clearUpdateRanges();
      index.addUpdateRange(0, count);
      index.needsUpdate = true;
    }
  };
}

// Las trayectorias urbanas se agrupan por zona. La caja contiene el
// trayecto completo de cada miembro, incluso si cruza el límite de zona.
export function pathTiles(fleet) {
  const cells = new Map();
  for (const actor of fleet) {
    const [x, z, u, v] = actor.bounds;
    const key = Math.floor((x + u) / 12) + "," + Math.floor((z + v) / 12);
    if (!cells.has(key)) cells.set(key, { bounds: new T.Box3(), actors: [] });
    const cell = cells.get(key);
    cell.bounds.expandByPoint(new T.Vector3(x, 0, z));
    cell.bounds.expandByPoint(new T.Vector3(u, 0.2, v));
    cell.actors.push(actor);
  }
  return [...cells.values()];
}
