import { vehicle } from "./vehicles.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import capy from "./carpincho.glb?url";
import pombero from "./pombero.glb?url";

import ruca from "./ruca.glb?url";
const files = { 0: capy, 3: pombero, 5: ruca };

export const names = [
  "Carpincho",
  "Batata y queso",
  "Mate",
  "Pombero",
  "VW Amarok",
  "Ruca",
];
const clay = new T.MeshStandardMaterial({
  color: 0x9eaab5,
  roughness: 0.8,
  side: T.DoubleSide,
});
const shadedClay = clay.clone();
shadedClay.vertexColors = true;
export async function model(id) {
  if (id === 4) return vehicle(clay);
  if (files[id]) {
    const { scene } = await new GLTFLoader().loadAsync(files[id]);
    scene.traverse((m) => {
      if (m.isMesh) {
        m.material = shadedClay;
        if (m.geometry.attributes.color)
          m.geometry.setAttribute("cavity", m.geometry.attributes.color);
      }
    });
    if (id === 3) scene.rotation.y = T.MathUtils.degToRad(180 - 235);
    if (id === 5) scene.rotation.y = -0.39;
    return scene;
  }
  const group = new T.Group();
  function part(geometry, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, clay);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  if (id === 1) {
    // Uneven knife cuts and a slightly compressed cheese layer.
    for (const [i, height] of [0.59, 0.76].entries()) {
      const width = i ? 2.93 : 3,
        depth = i ? 1.81 : 1.84;
      const slab = new T.BoxGeometry(width, height, depth, 54, 14, 34);
      const radius = i ? 0.034 : 0.054;
      const corner = new T.Vector3(width, height, depth)
        .multiplyScalar(0.5)
        .addScalar(-radius);
      const pos = slab.attributes.position;
      const p = new T.Vector3(),
        core = new T.Vector3();
      for (let k = 0; k < pos.count; k++) {
        p.fromBufferAttribute(pos, k);
        core.copy(p);
        for (let axis of ["x", "y", "z"])
          core[axis] = T.MathUtils.clamp(p[axis], -corner[axis], corner[axis]);
        p.sub(core).setLength(radius).add(core);
        const { x, y, z } = p;
        const variation = Math.cos(6 * x + 3 * z) * Math.sin(4 * z - 2 * x);
        p.y += 0.008 * variation + 0.008 * Math.sin(3 * x + z);
        p.z += 0.009 * Math.sin(6 * x + y) + 0.006 * Math.sin(15 * y + 3 * x);
        p.x += 0.015 * Math.cos(z * 3 + 2 * y);
        if (!i) {
          for (const [cx, cy, size] of [
            [0.46, 0.03, 0.1],
            [-0.81, -0.06, 0.063],
            [1.15, -0.12, 0.072],
            [-0.1, 0.144, 0.064],
          ]) {
            p.z -=
              0.033 *
              Math.sign(z) *
              Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (size * size));
          }
        }
        pos.setXYZ(k, p.x, p.y, p.z);
      }
      slab.computeVertexNormals();
      part(slab, i * 0.03, i * 0.677).rotation.y = i * 0.074;
    }
  } else {
    const profile = [
      [0, 0],
      [0.65, 0],
      [0.71, 0.043],
      [0.71, 0.13],
      [0.68, 0.16],
      [0.83, 0.32],
      [0.96, 0.56],
      [1, 0.87],
      [0.98, 1.08],
      [0.89, 1.33],
      [0.73, 1.57],
      [0.69, 1.76],
      [0.727, 1.79],
      [0.75, 1.878],
      [0.847, 1.949],
      [0.85, 1.99],
      [0.81, 2.016],
      [0.766, 2.01],
      [0.642, 1.91],
      [0.6, 1.81],
      [0.604, 1.73],
      [0, 1.73],
    ];
    part(
      new T.LatheGeometry(
        profile.map((p) => new T.Vector2(...p)),
        56,
      ),
    );
    // Rolled metal rim and a sloping bed of loose yerba.
    for (const [y, radius, thickness] of [
      [1.99, 0.806, 0.043],
      [1.88, 0.747, 0.021],
      [0.145, 0.69, 0.025],
    ]) {
      part(new T.TorusGeometry(radius, thickness, 10, 80), 0, y).rotation.x =
        Math.PI / 2;
    }
    const herbs = new T.RingGeometry(0.001, 0.626, 88, 28);
    const vertices = herbs.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i),
        z = vertices.getY(i);
      const grain = Math.sin(109 * x + 19 * z) * Math.cos(137 * z - 22 * x);
      vertices.setZ(
        i,
        0.111 - 0.133 * x + 0.026 * grain + 0.02 * Math.cos(8 * x + 5 * z),
      );
    }
    herbs.computeVertexNormals();
    part(herbs, 0, 1.723).rotation.x = -Math.PI / 2;
    const stem = new T.CatmullRomCurve3(
      [
        [0.25, 1.68, 0],
        [0.63, 2.55, 0],
        [0.83, 3.04, 0],
        [1.14, 3.38, 0],
      ].map((p) => new T.Vector3(...p)),
    );
    part(new T.TubeGeometry(stem, 24, 0.063, 16));
    for (const y of [2.66, 2.7, 2.74])
      part(
        new T.CylinderGeometry(0.087, 0.087, 0.032, 24),
        0.63 + (y - 2.55) * 0.386,
        y,
      ).rotation.z = -0.38;
    const tip = part(
      new RoundedBoxGeometry(0.092, 0.272, 0.139, 3, 0.038),
      1.15,
      3.386,
    );
    tip.rotation.z = -0.845;
    for (let i = 0; i < 3; i++)
      part(
        new T.CylinderGeometry(0.074, 0.074, 0.02, 32),
        0.713 + 0.014 * i,
        2.852 + 0.036 * i,
      ).rotation.z = -0.38;
  }
  return group;
}
export function normalize(object) {
  const box = new T.Box3().setFromObject(object, true);
  const size = Math.max(...box.getSize(new T.Vector3()).toArray());
  if (!Number.isFinite(size) || size <= 0)
    throw Error("Geometría vacía o inválida");
  const wrapper = new T.Group();
  object.position.sub(box.getCenter(new T.Vector3()));
  wrapper.add(object);
  wrapper.scale.setScalar(3.65 / size);
  wrapper.updateMatrixWorld();
  return wrapper;
}
