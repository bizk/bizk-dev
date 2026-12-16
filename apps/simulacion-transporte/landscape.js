import * as T from "three";
import { roads } from "./network.js";
import parks from "./parks.json";

// Cache static surfaces in the same render layer as the city. Each tile is
// independently frustum culled, and none of the ground overlays write depth.
function surface(scene, material, order) {
  const tiles = new Map();
  return {
    tile(x, z) {
      const key = Math.floor(x / 22) + "," + Math.floor(z / 22);
      if (!tiles.has(key))
        tiles.set(key, { position: [], index: [], road: [] });
      return tiles.get(key);
    },
    finish() {
      for (const { position, index, road } of tiles.values()) {
        const geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
        if (road.length)
          geo.setAttribute("road", new T.Float32BufferAttribute(road, 3));
        geo.setIndex(index);
        const mesh = new T.Mesh(geo, material);
        mesh.userData.surface = true;
        mesh.renderOrder = order;
        mesh.layers.set(1);
        scene.add(mesh);
      }
    },
  };
}
function streets(scene) {
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec3 road;
 varying vec3 street;
 void main(){street=road;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 street;
 void main(){
 float lateral=abs(street.x),depth=1./gl_FragCoord.w;
 float aa=max(.012,fwidth(street.x)*.6);
 float major=step(1.5,street.z);
 float curb=smoothstep(.76-aa,.76+aa,lateral);
 vec3 pavement=mix(vec3(.055,.124,.185),vec3(.07,.17,.237),major);
 vec3 color=mix(pavement,vec3(.115,.26,.318),curb);
 float rim=1.-smoothstep(.008,.028+aa,abs(lateral-.78));
 float dash=step(.39,fract(street.y*9.));
 float stripe=1.-smoothstep(.006,.02+aa,lateral);
 float lanes=1.-smoothstep(.01,.02+aa,abs(lateral-.39));
 float paint=mix(dash*stripe,stripe+dash*lanes,major)*step(.5,street.z);
 color+=vec3(.33,.56,.61)*paint*(1.-smoothstep(4.,21.,depth));
 color+=vec3(.10,.29,.33)*rim*(1.-smoothstep(7.,42.,depth));
 gl_FragColor=vec4(color,1.);
 }`,
  });
  material.forceSinglePass = true;
  const grid = surface(scene, material, 0);
  for (const r of roads) {
    const width = [0.045, 0.11, 0.135, 0.15][r.kind];
    // Average adjacent normals so bends share the same two vertices.
    let prior;
    const normals = [];
    for (let i = 1; i < r.points.length; i++) {
      const [x, z] = r.points[i - 1],
        [u, v] = r.points[i],
        len = Math.hypot(u - x, v - z) || 1;
      normals.push([(v - z) / len, (x - u) / len]);
    }
    for (let i = 0; i < r.points.length; i++) {
      const [x, z] = r.points[i],
        a = normals[i - 1] || normals[0],
        b = normals[i] || a;
      const m = width / Math.max(0.65, 1 + a[0] * b[0] + a[1] * b[1]);
      const next = [x, z, (a[0] + b[0]) * m, (a[1] + b[1]) * m, r.ends[i]];
      if (prior) {
        const tile = grid.tile(x, z),
          start = tile.position.length / 3;
        for (const [px, pz, dx, dz, t] of [prior, next])
          for (const sign of [-1, 1]) {
            tile.position.push(px + sign * dx, 0.003, pz + sign * dz);
            tile.road.push(sign, t, r.kind);
          }
        tile.index.push(
          start,
          start + 1,
          start + 2,
          start + 1,
          start + 3,
          start + 2,
        );
      }
      prior = next;
    }
  }
  grid.finish();
}

export function landscape(scene, instance, upload) {
  streets(scene);
  const grass = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `varying vec2 ground;
 void main(){ground=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 ground;
 void main(){
 float pattern=.5+.25*sin(ground.x*7.+ground.y*4.)+.25*cos(ground.y*13.-ground.x*2.);
 vec3 lawn=mix(vec3(.012,.21,.165),vec3(.023,.42,.235),pattern);
 gl_FragColor=vec4(lawn,1.);
 }`,
  });
  grass.forceSinglePass = true;
  const grid = surface(scene, grass, -0.5);
  const trees = [],
    labels = [];
  for (const [name, x, z, rings, samples] of parks) {
    const paths = rings.map((ring) =>
      ring.map(([a, b]) => new T.Vector2(a, b)),
    );
    const tile = grid.tile(x, z),
      start = tile.position.length / 3;
    const faces = T.ShapeUtils.triangulateShape(paths[0], paths.slice(1));
    for (const loop of paths)
      for (const p of loop) tile.position.push(p.x, 0.001, p.y);
    for (const [a, b, c] of faces)
      tile.index.push(start + a, start + b, start + c);
    if (name) labels.push({ name, x, z });
    for (const [tx, tz] of samples) {
      const seed = Math.abs(Math.sin(tx * 31.7 + tz * 12.3) * 15837) % 1;
      trees.push({ x: tx, z: tz, size: 0.075 + 0.092 * seed, seed });
    }
  }
  grid.finish();
  const wood = new T.MeshBasicMaterial({ color: 0x876e4d });
  const foliage = new T.ShaderMaterial({
    vertexShader: `varying vec3 color;
 void main(){
 vec4 p=instanceMatrix*vec4(position,1.);
 float tint=fract(sin(dot(instanceMatrix[3].xz,vec2(4.22,5.33)))*651.4);
 float light=.72+.26*normal.y+.16*normal.x;
 color=mix(vec3(.015,.56,.35),vec3(.28,.86,.37),tint)*light;
 gl_Position=projectionMatrix*modelViewMatrix*p;
 }`,
    fragmentShader: `varying vec3 color;
 void main(){gl_FragColor=vec4(color,1.);}`,
  });
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.5, 0.72, 1, 5),
    wood,
    trees.length,
  );
  const crowns = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.5, 0),
    foliage,
    trees.length,
  );
  for (const mesh of [trunks, crowns]) {
    mesh.layers.set(1);
    mesh.frustumCulled = false;
    mesh.count = 0;
    scene.add(mesh);
  }
  const sphere = new T.Sphere(new T.Vector3(), 0.2);
  function update(frustum, depth, near, far, detail) {
    trunks.count = crowns.count = 0;
    if (detail <= 0) return;
    for (const { x, z, size, seed } of trees) {
      const t = depth(x, 0, z);
      if (t > far || t < -0.2) continue;
      sphere.center.set(x, size * 0.5, z);
      if (!frustum.intersectsSphere(sphere)) continue;
      const fade = T.MathUtils.smoothstep(t, near, far);
      const h =
        size *
        (1 -
          T.MathUtils.smoothstep(fade, 0.2 + seed * 0.45, 0.53 + seed * 0.47)) *
        detail;
      if (h < 0.01) continue;
      instance(
        trunks,
        trunks.count++,
        x,
        h * 0.26,
        z,
        h * 0.095,
        h * 0.52,
        h * 0.095,
      );
      instance(
        crowns,
        crowns.count++,
        x,
        h * 0.75,
        z,
        h * 0.9,
        h,
        h * 0.86,
        seed * 6,
      );
    }
    upload(trunks);
    upload(crowns);
  }
  return { update, labels };
}
