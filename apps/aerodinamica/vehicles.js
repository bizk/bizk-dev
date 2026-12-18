import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Approximate profiles in metres. X runs from the front to the tail.
export function vehicle(material) {
  const car = new T.Group();
  const [front, rear, axle, r, w, base, belt] = [
    -2.6, 2.6, 1.55, 0.377, 0.925, 0.4, 1.23,
  ];
  const arch = r + 0.058;
  function part(g, x, y, z) {
    const mesh = new T.Mesh(g, material);
    mesh.position.set(x, y, z);
    car.add(mesh);
    return mesh;
  }
  function box(x, y, z, l, h, d, b = 0.018) {
    return part(new RoundedBoxGeometry(l, h, d, 1, b), x, y, z);
  }
  function panel(path, width, bevel, offset = 0) {
    const shape = new T.Shape(path.map(([x, y]) => new T.Vector2(x, y)));
    const g = new T.ExtrudeGeometry(shape, {
      depth: width - 2 * bevel,
      bevelSegments: 3,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    return part(g, 0, 0, offset - width / 2 + bevel);
  }
  function disc(x, y, z, radius, depth) {
    const m = part(new T.CylinderGeometry(radius, radius, depth, 32), x, y, z);
    m.rotation.x = Math.PI / 2;
    return m;
  }
  // Cut the wheel openings into the profile before extruding the lower shell.
  const outline = [[front + 0.085, base]];
  for (const x of [-axle, axle]) {
    if (base < r) outline.push([x - arch, base]);
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * (1 - i / 20);
      outline.push([
        x + arch * Math.cos(a),
        Math.max(r, base) + arch * Math.sin(a),
      ]);
    }
    if (base < r) outline.push([x + arch, base]);
  }
  outline.push([rear - 0.07, base], [rear - 0.035, 0.76]);
  outline.push([0.92, 0.77], [0.92, belt - 0.052]);
  outline.push(
    [-0.75, belt - 0.05],
    [-2.36, 1.08],
    [front + 0.07, 1.01],
    [front + 0.04, base + 0.13],
  );
  const hull = panel(outline, 2 * w, 0.037);
  // Round the nose toward the fenders.
  function roundNose(mesh) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const lateral = Math.abs(p.getZ(i) + mesh.position.z) / w;
      const weight = Math.max(
        0,
        1 - (p.getX(i) + mesh.position.x - front) / 0.56,
      );
      p.setX(i, p.getX(i) + weight * lateral ** 4 * 0.09);
    }
    mesh.geometry.computeVertexNormals();
  }
  roundNose(hull);
  box(0, base + 0.06, 0, axle * 2 + 0.55, 0.19, w * 1.39);
  // Taper the greenhouse at the roof and round the front and rear pillars.
  const cab = [
    [-1.32, 1.17],
    [-0.76, 1.708],
    [-0.62, 1.75],
    [0.69, 1.75],
    [0.815, 1.68],
    [0.86, 1.19],
  ];
  const cabin = panel(cab, 2 * w - 0.035, 0.072);
  const taper = (y) => 0.17 * (y - belt);
  const pos = cabin.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i) + cabin.position.z;
    pos.setZ(i, pos.getZ(i) - Math.sign(z) * taper(pos.getY(i)));
  }
  cabin.geometry.computeVertexNormals();
  // Exposed load bed with floor, side rails and tailgate.
  box(1.72, 0.79, 0, 1.69, 0.085, 1.8);
  box(2.55, 1, 0, 0.106, 0.48, 1.83);
  box(2.61, 1.132, 0, 0.035, 0.057, 0.325);
  for (const s of [-1, 1]) {
    {
      box(1.738, 1, s * (w - 0.064), 1.65, 0.48, 0.128, 0.034);
      box(1.74, 1.242, s * (w - 0.064), 1.7, 0.035, 0.14);
      box(0.01, 0.314, s * 0.93, 2.09, 0.07, 0.155);
    }
    for (const x of [-axle, axle]) {
      const wheelZ = w - 0.077;
      const tyre = part(
        new T.TorusGeometry(0.782 * r, 0.218 * r, 12, 40),
        x,
        r,
        s * wheelZ,
      );
      tyre.scale.z = 1.4;
      part(
        new T.TorusGeometry(0.217, 0.016, 8, 48),
        x,
        r,
        s * (wheelZ + 0.092),
      );
      for (let j = 0; j < 40; j++) {
        const a = (2 * Math.PI * j) / 40;
        part(
          new T.BoxGeometry(0.016, 0.035, 0.133),
          x + 0.371 * Math.cos(a),
          r + 0.371 * Math.sin(a),
          wheelZ * s,
        ).rotation.z = a;
      }
      disc(x, r, s * wheelZ, r * 0.61, 0.163);
      disc(x, r, s * (wheelZ + 0.092), r * 0.175, 0.039);
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        box(
          x + Math.cos(a) * r * 0.36,
          r + Math.sin(a) * r * 0.36,
          s * (wheelZ + 0.087),
          r * 0.45,
          r * 0.106,
          0.026,
          0.008,
        ).rotation.z = a;
      }
      const flare = part(
        new T.TorusGeometry(arch + 0.01, 0.042, 7, 32, Math.PI),
        x,
        Math.max(r, base),
        s * w,
      );
      flare.scale.z = 1.4;
    }
    const windows = [
      [
        [-1.203, 1.235],
        [-0.689, 1.675],
        [-0.276, 1.675],
        [-0.276, 1.235],
      ],
      [
        [-0.184, 1.235],
        [-0.184, 1.675],
        [0.633, 1.675],
        [0.709, 1.235],
      ],
    ];
    for (const path of windows) {
      const pane = panel(path, 0.031, 0.012);
      pane.rotation.x = -s * Math.atan(0.17);
      pane.position.z = s * (w - 0.009 + 0.17 * belt) - 0.004;
      pane.scale.y = Math.hypot(1, 0.17);
    }
    const pillar = -0.23;
    box(pillar, (belt + base) / 2, s * w, 0.014, belt - base, 0.012, 0.004);
    for (const x of [pillar - 0.156, 0.593])
      box(x, belt - 0.113, s * (w + 0.019), 0.154, 0.038, 0.04);
    const mirrorX = -1.091;
    box(mirrorX, belt + 0.04, s * w, 0.08, 0.06, 0.244);
    box(mirrorX, belt + 0.095, s * (w + 0.124), 0.137, 0.124, 0.19, 0.047);
    box(rear - 0.043, 1.008, s * (w - 0.091), 0.122, 0.36, 0.19, 0.04);
    const lamp = box(
      front + 0.019,
      0.927,
      s * w * 0.743,
      0.096,
      0.183,
      w * 0.456,
      0.043,
    );
    roundNose(lamp);
    const fog = disc(front + 0.016, base + 0.253, s * w * 0.714, 0.061, 0.062);
    fog.rotation.set(0, 0, Math.PI / 2);
    // Add raised trim along each front pillar.
    box(-1.091, 1.51, s * (w - 0.122), 0.75, 0.047, 0.054).rotation.z = 0.765;
  }
  roundNose(box(front + 0.012, base + 0.084, 0, 0.143, 0.166, w * 1.95, 0.047));
  for (let i = 0; i < 4; i++)
    box(front - 0.008, base + 0.168 + i * 0.039, 0, 0.046, 0.016, w * 1.14);
  for (const s of [-1, 1])
    box(-1.943, 1.146, s * 0.607, 1.189, 0.037, 0.08).rotation.z = 0.085;
  box(rear - 0.015, base + 0.071, 0, 0.154, 0.143, w * 1.964, 0.046);
  // Recessed grille ribs, windshield, wipers and ridged pickup bed.
  box(-1.115, 1.49, 0, 0.062, 0.688, 1.49, 0.027).rotation.z = -0.765;
  for (const s of [-1, 1]) {
    box(-1.354, 1.273, 0.39 * s, 0.047, 0.026, 0.59, 0.01).rotation.x = 0.067;
    box(0.935, 0.947, 0.7 * s, 0.067, 0.44, 0.216, 0.021);
    box(0.011, 1.063, 0.923 * s, 1.78, 0.028, 0.02, 0.009);
    box(0.034, 0.489, 0.92 * s, 1.848, 0.034, 0.032, 0.014);
  }
  for (let k = -5; k <= 5; k++) {
    box(1.719, 0.843, 0.123 * k, 1.54, 0.026, 0.051, 0.012);
    box(front + 0.006, 0.922, 0.078 * k, 0.035, 0.203, 0.017, 0.005);
  }
  const grille = 0.917;
  for (const dy of [-1, 0, 1])
    box(front - 0.015, grille + dy * 0.073, 0, 0.054, 0.023, w * 0.986);
  box(front - 0.058, base + 0.089, 0, 0.036, 0.106, 0.43);
  const badge = disc(front - 0.056, grille, 0, 0.095, 0.038);
  badge.rotation.set(0, 0, Math.PI / 2);
  // Nose points toward the default southwest inlet.
  car.rotation.y = T.MathUtils.degToRad(270 - 235);
  return car;
}
