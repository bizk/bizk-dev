import * as T from "three";

import { roads, locate } from "./network.js";
import { routes } from "./flows.js";

export function geography(scene, camera, controls, parks) {
  const labels = document.createElement("canvas");
  labels.id = "streetNames";
  document.querySelector("#map").append(labels);
  const pen = labels.getContext("2d");
  const anchors = [];
  let centerLines;
  for (const [list, color, alpha] of [
    [roads, 0x389cca, 0.46],
    [routes, 0xffb667, 0.54],
  ]) {
    const tiles = new Map();
    const layer = new T.Group();
    scene.add(layer);
    for (const r of list) {
      r.bus = list === routes || r.bus;
      for (let i = 1; i < r.points.length; i++) {
        const [x, z] = r.points[i - 1],
          [a, b] = r.points[i];
        const id = Math.floor(x / 16) + "," + Math.floor(z / 16);
        if (!tiles.has(id)) tiles.set(id, []);
        tiles.get(id).push(x, 0.01, z, a, 0.01, b);
      }
      if (list === roads && r.name && r.length > 0.45) {
        const n = Math.ceil(r.length / 1.6);
        for (let j = 0; j < n; j++)
          anchors.push({ ...locate(r, ((j + 0.5) * r.length) / n), r });
      }
    }
    const material = new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity: alpha,
      fog: false,
      depthWrite: false,
    });
    if (list === roads) centerLines = material;
    for (const pairs of tiles.values()) {
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(pairs, 3));
      const lines = new T.LineSegments(geo, material);
      lines.renderOrder = 1;
      if (list === roads) lines.layers.set(1);
      layer.add(lines);
    }
    if (list === routes) routes.overlay = layer;
  }
  anchors.sort(
    (a, b) => (b.r.kind === 2) - (a.r.kind === 2) || b.r.length - a.r.length,
  );
  let prior = "";
  function drawNames(following, frustum, clip) {
    const d = controls.getDistance();
    centerLines.opacity = 0.45 * T.MathUtils.smoothstep(d, 16, 60);
    centerLines.visible = centerLines.opacity > 0;
    const key = [
      clip.x,
      clip.y,
      following,
      innerWidth,
      innerHeight,
      ...camera.matrixWorld.elements.map((n) => n.toFixed(3)),
    ].join(",");
    if (prior === key) return;
    prior = key;
    const ratio = Math.min(devicePixelRatio, 2);
    if (
      labels.width !== Math.floor(innerWidth * ratio) ||
      labels.height !== Math.floor(innerHeight * ratio)
    ) {
      labels.width = innerWidth * ratio;
      labels.height = innerHeight * ratio;
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, labels.width, labels.height);
    pen.globalAlpha = 1;
    if (d > 125) return;
    pen.scale(ratio, ratio);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineJoin = "round";
    pen.lineWidth = 4;
    pen.strokeStyle = "#03101fea";
    const boxes = following
        ? [{ x: innerWidth / 2, y: innerHeight / 2, w: 50, h: 50 }]
        : [],
      used = new Map();
    const p = new T.Vector3(),
      q = new T.Vector3();
    for (const { x, z, name } of parks) {
      if (
        Math.hypot(x - controls.target.x, z - controls.target.z) > d * 0.95 ||
        used.has(name)
      )
        continue;
      if (!frustum.containsPoint(p.set(x, 0.15, z))) continue;
      p.project(camera);
      if (
        Math.abs(p.x) > 0.9 ||
        Math.abs(p.y) > 0.85 ||
        Math.abs(p.z) > 1 ||
        d > 65
      )
        continue;
      const sx = ((1 + p.x) * innerWidth) / 2,
        sy = ((1 - p.y) * innerHeight) / 2;
      const w = name.length * 3.4 + 12;
      if (
        boxes.some(
          (b) => Math.abs(sx - b.x) < w + b.w && Math.abs(sy - b.y) < 20 + b.h,
        )
      )
        continue;
      boxes.push({ x: sx, y: sy, w, h: 14 });
      used.set(name, [sx, sy]);
      pen.font = '600 12px "Space Grotesk Variable", sans-serif';
      pen.fillStyle = "#84f9b7";
      pen.strokeText(name, sx, sy);
      pen.fillText(name, sx, sy);
    }
    for (const { x, z, angle, r } of anchors) {
      const major = r.kind === 2;
      if (
        (!major && d > 36) ||
        Math.abs(x - controls.target.x) > d * 2.5 ||
        Math.abs(z - controls.target.z) > d * 2.5
      )
        continue;
      if (!frustum.containsPoint(p.set(x, 0.04, z))) continue;
      p.project(camera);
      if (Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.9 || p.z > 1) continue;
      const sx = ((1 + p.x) * innerWidth) / 2,
        sy = ((1 - p.y) * innerHeight) / 2;
      const distance =
        1 /
        (camera.projectionMatrixInverse.elements[11] * p.z +
          camera.projectionMatrixInverse.elements[15]);
      if (distance > 1.4 * d) continue;
      pen.globalAlpha =
        1 - Math.min(1, Math.max(0, (distance / d - 1.08) / 0.32));
      const previous = used.get(r.name);
      if (previous && Math.hypot(sx - previous[0], sy - previous[1]) < 480)
        continue;
      q.set(x + Math.sin(angle) * 0.1, 0.04, z + Math.cos(angle) * 0.1).project(
        camera,
      );
      let rot = Math.atan2((p.y - q.y) * innerHeight, (q.x - p.x) * innerWidth);
      if (Math.abs(rot) > Math.PI / 2) rot += Math.PI;
      pen.font =
        (major ? "600 12px" : "500 11px") +
        ' "Space Grotesk Variable",sans-serif';
      const width =
        r.labelWidth ?? (r.labelWidth = pen.measureText(r.name).width);
      const w = (Math.abs(Math.cos(rot)) * width) / 2 + 14,
        h = (Math.abs(Math.sin(rot)) * width) / 2 + 12;
      if (
        boxes.some(
          (b) => Math.abs(sx - b.x) < w + b.w && Math.abs(sy - b.y) < h + b.h,
        )
      )
        continue;
      boxes.push({ x: sx, y: sy, w, h });
      used.set(r.name, [sx, sy]);
      pen.save();
      pen.translate(sx, sy);
      pen.rotate(rot);
      pen.fillStyle = major ? "#c0e6f7" : "#97b9cf";
      pen.strokeText(r.name, 0, 0);
      pen.fillText(r.name, 0, 0);
      pen.restore();
      if (boxes.length > 70) break;
    }
  }
  return { drawNames };
}
