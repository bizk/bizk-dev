import * as T from "three";

// Resolver todo el día en orden de llegada, independientemente de la cámara
// y de los saltos del reloj. Los horarios están en minutos simulados.
export const tramOpen = 300,
  tramClose = 1425;
export function fireSchedule(fleet, random = Math.random, forced) {
  const candidates = [];
  for (const unit of fleet) {
    unit.incidents = [];
    const { duration, offset, r } = unit;
    for (let cycle = Math.floor((tramOpen + offset) / duration); ; cycle++) {
      const start = cycle * duration - offset;
      if (start >= tramClose) break;
      if (
        forced
          ? unit !== forced.unit || start !== forced.start
          : random() >= 0.05
      )
        continue;
      const reverse = !!(cycle % 2);
      const index = forced
        ? 0
        : 1 + Math.floor(random() * (r.stations.length - 2));
      const stop = r.stations[reverse ? r.stations.length - 1 - index : index];
      const d = reverse ? r.length - stop.d : stop.d;
      const delay = d / r.speed + index * r.dwell;
      const at = start + delay;
      if (at >= tramOpen && at < tramClose)
        candidates.push({
          unit,
          start,
          reverse,
          index,
          delay,
          at,
          end: at + 60,
        });
    }
  }
  let freeAt = 0;
  for (const event of candidates.sort((a, b) => a.at - b.at)) {
    const { unit, ...incident } = event;
    if (event.at < freeAt || cancelled(unit, event.start)) continue;
    unit.incidents.push(incident);
    freeAt = event.end;
  }
}

export function cancelled(unit, start) {
  return unit.incidents.some((e) => start > e.start && start < e.end);
}

export function incidentAt(unit, t) {
  // Una interrupción nocturna puede continuar después de medianoche.
  const minute = t < tramOpen ? t + 1440 : t;
  return unit.incidents.find((e) => minute >= e.at && minute < e.end);
}

export function smokeEffect(parent, capacity, batch, camera) {
  // Una textura compartida y una sola tanda para todas las columnas de humo.
  const cloud = document.createElement("canvas");
  cloud.width = cloud.height = 96;
  const pen = cloud.getContext("2d");
  for (let i = 0; i < 9; i++) {
    const x = 48 + Math.sin(i * 2.4) * 16,
      y = 48 + Math.cos(i * 2.4) * 16;
    const fog = pen.createRadialGradient(x, y, 1, x, y, 27 + (i % 5));
    fog.addColorStop(0, "rgba(255,255,255,.8)");
    fog.addColorStop(0.52, "rgba(255,255,255,.38)");
    fog.addColorStop(1, "rgba(255,255,255,0)");
    pen.fillStyle = fog;
    pen.fillRect(0, 0, 96, 96);
  }
  const count = 10;
  const opacity = 0.27;
  const smoke = batch(parent, capacity * count, "white", 11, opacity);
  smoke.geometry = new T.PlaneGeometry();
  smoke.material.map = new T.CanvasTexture(cloud);
  const base = new T.Color("#514e51"),
    tip = new T.Color("#bdc8d0"),
    color = new T.Color();
  const transform = new T.Matrix4();
  const scale = new T.Vector3();
  function draw(a, distance) {
    // Mantener la escala del mundo y desvanecer el humo al alejarse.
    const fade = 1 - T.MathUtils.smoothstep(distance, 8, 36);
    if (!fade) return;
    smoke.material.opacity = opacity * fade;
    const height = 0.51;
    const t = a.elapsed * 3.2 + a.id * 0.31;
    for (let i = 0; i < count; i++) {
      const age = (i / count + t) % 1;
      const phase = i * 2.4 + t * 3;
      const spread = 0.065 * age;
      const diameter =
        height *
        (0.14 + 0.35 * age) *
        (1 - T.MathUtils.smoothstep(age, 0.71, 1));
      transform.makeRotationFromQuaternion(camera.quaternion);
      transform.scale(scale.set(diameter, diameter, 1));
      transform.setPosition(
        a.x + height * (0.31 * age * age + spread * Math.sin(phase)),
        a.y + 0.045 + height * age,
        a.z + height * (-0.26 * age * age + spread * Math.cos(phase)),
      );
      smoke.setColorAt(
        smoke.count,
        color.lerpColors(base, tip, Math.sqrt(age)),
      );
      smoke.setMatrixAt(smoke.count++, transform);
    }
    smoke.instanceColor.needsUpdate = true;
  }
  return { mesh: smoke, draw };
}
