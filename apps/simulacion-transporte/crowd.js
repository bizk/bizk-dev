import * as T from "three";

// Un solo plano por grupo. La textura compartida se prepara una vez, sin
// actualizar matrices ni geometría por cada cabeza o cuerpo en la fila.
export function crowdProps(parent, capacity) {
  const props = [];
  for (let count = 2; count <= 6; count++) {
    const canvas = document.createElement("canvas");
    canvas.width = count * 48;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    for (let i = 0; i < count; i++) {
      const x = i * 48 + 24,
        y = 20 + ((i * 7) % 10);
      ctx.fillStyle = i % 2 ? "#42dba0" : "#53f8b9";
      ctx.fillRect(x - 17, y + 17, 34, 47);
      ctx.fillStyle = "#d2ffed";
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.fill();
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const prop = new T.InstancedMesh(
      new T.PlaneGeometry(0.048 * count, 0.096),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        alphaTest: 0.12,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
      Math.ceil(capacity / count),
    );
    prop.instanceMatrix.setUsage(T.DynamicDrawUsage);
    prop.frustumCulled = false;
    prop.renderOrder = 9;
    prop.count = 0;
    parent.add(prop);
    props.push(prop);
  }
  return props;
}
