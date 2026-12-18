import { smokeEffect, fireSchedule } from "./incidents.js";
import { cameraGeometry, pathTiles } from "./visibility.js";
import { crowdProps } from "./crowd.js";
import { landscape } from "./landscape.js";
import { createHeatmap } from "./heatmap.js";
import { cityDepth, focusRange } from "./depth.js";
import { blocks } from "./frontage.js";
import { locate } from "./network.js";
import { geography } from "./geography.js";
import {
  createMobility,
  active,
  advance,
  transitPassengers,
  samplePassenger,
  detail,
  keep,
} from "./mobility.js";
import { tracker } from "./tracking.js";
import city from "./caba.json";
import { profile, stops, routes, services } from "./flows.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createIcons,
  MapPin,
  ChevronDown,
  ChevronUp,
  Check,
  CircleHelp,
  Maximize,
  Layers,
  Plus,
  Minus,
  Scan,
  Pause,
  Play,
  CarFront,
  BusFront,
  TramFront,
  TrainFront,
  Footprints,
  Landmark,
  Eye,
  EyeOff,
  Crosshair,
  Flame,
  ScanSearch,
  ArrowUpRight,
  ArrowDownRight,
  MousePointer2,
  Move3d,
  Mouse,
} from "lucide";
import "@fontsource-variable/space-grotesk";
import "@fontsource/ibm-plex-mono";
import "./style.css";
import stations from "./stations.json";
const $ = (s) => document.querySelector(s),
  icons = {
    MapPin,
    ChevronDown,
    ChevronUp,
    Check,
    CircleHelp,
    Maximize,
    Layers,
    Plus,
    Minus,
    Scan,
    Pause,
    Play,
    CarFront,
    BusFront,
    TramFront,
    TrainFront,
    Footprints,
    Landmark,
    Eye,
    EyeOff,
    Crosshair,
    Flame,
    ScanSearch,
    ArrowUpRight,
    ArrowDownRight,
    MousePointer2,
    Move3d,
    Mouse,
  };
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(47, innerWidth / innerHeight, 0.08, 1600),
  renderer = new T.WebGLRenderer({ antialias: false });
$("#map").append(renderer.domElement);
scene.background = new T.Color(0x041124);
scene.fog = new T.FogExp2(0x051327, 0.015);
const controls = new OrbitControls(camera, renderer.domElement);
controls.maxPolarAngle = 1.36;
controls.zoomToCursor = true;
controls.minDistance = 1.5;
controls.maxDistance = 1200;
controls.screenSpacePanning = false;
// Recortar el trabajo oculto por los paneles opacos sin desplazar la cámara.
const crop = new T.Matrix4(),
  clip = new T.Vector4();
function updateCrop() {
  const left =
    innerWidth > 700 && !$("#body").hidden ? $("#layers").offsetWidth : 0;
  const top = $("header").offsetHeight,
    bottom = $("#timeline").offsetHeight;
  const width = Math.max(1, innerWidth - left),
    height = Math.max(1, innerHeight - top - bottom);
  clip.set(
    left / innerWidth,
    bottom / innerHeight,
    width / innerWidth,
    height / innerHeight,
  );
  crop.set(
    innerWidth / width,
    0,
    0,
    -left / width,
    0,
    innerHeight / height,
    0,
    (top - bottom) / height,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1,
  );
  renderer.setScissor(left, bottom, width, height);
  renderer.setScissorTest(true);
}
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(
    Math.min(
      devicePixelRatio,
      1.5,
      Math.sqrt(2450000 / (innerWidth * innerHeight)),
    ),
  );
  renderer.setSize(innerWidth, innerHeight);
  updateCrop();
}
resize();
onresize = resize;
function downtown() {
  $("#district").value = "";
  controls.target.set(0, 0, 0);
  camera.position.set(12, 17, 21);
  controls.update();
}
function reset() {
  $("#district").value = "";
  const h = Math.max(
    269,
    225 / camera.aspect,
    innerWidth > 700 ? (238 * innerHeight) / (innerWidth - 282) : 0,
  );
  controls.target.set(
    -48 - (innerWidth > 700 ? (135 * h * 0.87) / innerHeight : 0),
    0,
    37,
  );
  camera.position
    .copy(controls.target)
    .add(new T.Vector3(0, h * 0.84, h * 0.54));
  controls.update();
}
reset();
const vec = (...args) => new T.Vector3(...args),
  box = new T.BoxGeometry(),
  obj = new T.Object3D();
let seed = 97;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function instance(mesh, i, x, y, z, w, h, d, angle = 0) {
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  obj.matrix.set(
    w * cos,
    0,
    d * sin,
    x,
    0,
    h,
    0,
    y,
    -w * sin,
    0,
    d * cos,
    z,
    0,
    0,
    0,
    1,
  );
  mesh.setMatrixAt(i, obj.matrix);
}
const buildingMaterial = new T.ShaderMaterial({
  vertexShader: `varying vec3 local; varying vec3 size; varying float depth; varying float side;
void main(){
local=position+.5; size=vec3(length(instanceMatrix[0].xyz),instanceMatrix[1].y,length(instanceMatrix[2].xyz));
vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
depth=-p.z; side=normal.y>.5?2.:abs(normal.x); gl_Position=projectionMatrix*p;}`,
  fragmentShader: `varying vec3 local; varying vec3 size; varying float depth; varying float side;
void main(){
vec2 uv=side>1.5?local.xz:(side>.5?local.zy:local.xy);
vec2 s=side>1.5?size.xz:(side>.5?size.zy:size.xy);
vec2 edge=min(uv,1.-uv)*s;
float outline=1.-smoothstep(.0,.006+min(depth,60.)*.00054,min(edge.x,edge.y));
vec3 col=mix(vec3(.016,.065,.145),vec3(.045,.34,.49),local.y*.7+side*.09);
if(side<1.5){
vec2 window=uv*s*vec2(22.,19.);
float light=step(.76,fract(sin(dot(floor(window),vec2(12.23,56.71)))*1756.));
col+=vec3(.025,.33,.48)*light*step(.48,fract(window.x))*step(.62,fract(window.y))*max(0.,1.-depth*.015);
}
col+=vec3(.06,.64,.89)*outline*(.38+local.y*.52);
gl_FragColor=vec4(mix(vec3(.018,.066,.13),col,max(.68,exp(-depth*.004))),1.);}`,
});
function outline(coords, color, opacity) {
  const geo = new T.BufferGeometry().setFromPoints(
    coords.map(([x, z]) => vec(x, 0.025, z)),
  );
  const indices = [];
  for (let i = 1; i < coords.length; i++) indices.push(i - 1, i);
  geo.setIndex(indices);
  const line = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthTest: false,
      fog: false,
    }),
  );
  line.renderOrder = 1;
  scene.add(line);
}
outline(city.border, 0x66fff3, 1);
for (const [, , , bounds] of city.districts) outline(bounds, 0x64eaff, 0.21);
// Cache a top-down rendering of the same footprints for distant views.
const atlas = document.createElement("canvas");
atlas.width = atlas.height = 2048;
const ctx = atlas.getContext("2d");
ctx.setTransform(8, 0, 0, 8, 144 * 8, 108 * 8);
const detailed = new T.InstancedMesh(box, buildingMaterial, lotsCount());
function lotsCount() {
  let n = 0;
  for (const rows of blocks.values()) n += rows.length;
  return n;
}
detailed.frustumCulled = false;
scene.add(detailed);
for (const rows of blocks.values()) {
  const bounds = new T.Box3();
  for (const p of rows) {
    const { x, z, height, width, depth, angle } = p;
    // Position-stable thinning retains tall landmarks longest.
    const priority =
      (Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758) % 1) * 0.7 +
      0.3 * Math.min(1, height / 1.5);
    p.retire = 0.46 + 0.65 * priority;
    p.zoomOut = 42 + priority * 45;
    const radius = (p.radius = Math.hypot(depth, width) / 2);
    bounds.expandByPoint(vec(x - radius, 0, z - radius));
    bounds.expandByPoint(vec(x + radius, height, z + radius));
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(-angle);
    ctx.fillStyle = "hsl(198 72% " + (33 + Math.min(height, 2) * 16) + "%)";
    ctx.fillRect(-depth / 2, -width / 2, depth, width);
    ctx.restore();
  }
  rows.bounds = bounds;
}
const previousView = new T.Matrix4();
const range = { value: new T.Vector2() };
const flat = { value: 0 };
const terrain = landscape(scene, instance, upload);
const viewDepth = (x, y, z) =>
  -(
    camera.matrixWorldInverse.elements[2] * x +
    camera.matrixWorldInverse.elements[6] * y +
    camera.matrixWorldInverse.elements[10] * z +
    camera.matrixWorldInverse.elements[14]
  );

const extents = new T.Box3();
function cullBuildings(distance) {
  if (previousView.equals(matrix)) return;
  previousView.copy(matrix);
  const near = range.value.x,
    far = range.value.y;
  terrain.update(
    frustum,
    viewDepth,
    near,
    far,
    1 - T.MathUtils.smoothstep(distance, 32, 64),
  );
  detailed.count = 0;
  if (!detailed.visible) return;
  for (const rows of blocks.values()) {
    if (!frustum.intersectsBox(rows.bounds)) continue;
    for (const {
      x,
      z,
      height,
      width,
      depth,
      angle,
      radius,
      retire,
      zoomOut,
    } of rows) {
      const fraction = (viewDepth(x, 0, z) - near) / (far - near);
      if (fraction >= retire || distance >= zoomOut) continue;
      const fade = T.MathUtils.smoothstep(fraction, retire - 0.35, retire);
      const h =
        height *
        (1 - fade) *
        (1 - T.MathUtils.smoothstep(distance, zoomOut - 18, zoomOut));
      if (h < 0.005) continue;

      extents.min.set(x - radius, 0, z - radius);
      extents.max.set(x + radius, height, z + radius);
      if (frustum.intersectsBox(extents))
        instance(
          detailed,
          detailed.count++,
          x,
          h / 2,
          z,
          depth,
          h,
          width,
          angle,
        );
    }
  }
  upload(detailed);
}
function upload(mesh) {
  const attribute = mesh.instanceMatrix;
  attribute.clearUpdateRanges();
  if (!mesh.count) return;
  attribute.addUpdateRange(0, mesh.count * 16);
  attribute.needsUpdate = true;
}
const overview = new T.Mesh(
  new T.PlaneGeometry(256, 256),
  new T.MeshBasicMaterial({
    map: new T.CanvasTexture(atlas),
    transparent: true,
    fog: false,
    depthWrite: false,
  }),
);
overview.rotation.x = -Math.PI / 2;
overview.position.set(-16, -0.01, 20);
overview.renderOrder = -1;
overview.material.onBeforeCompile = (shader) => {
  shader.uniforms.horizon = range;
  shader.uniforms.flatView = flat;
  shader.fragmentShader =
    "uniform vec2 horizon;uniform float flatView;\n" +
    shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
   float viewZ=1./gl_FragCoord.w;
   float farView=smoothstep(horizon.x,horizon.y,viewZ);
   diffuseColor.a*=max(flatView,farView*.75);
   if(diffuseColor.a<.001)discard;
   diffuseColor*=texture2D(map,vMapUv,farView*.75);
   diffuseColor.rgb=sqrt(diffuseColor.rgb);
 `,
    );
};
scene.add(overview);
function solid(geo, color, x, y, z, parent = scene) {
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const monument = solid(
  new T.CylinderGeometry(0.075, 0.18, 2.35, 4),
  0x98ffff,
  0,
  1.175,
  0,
);

monument.material = new T.MeshLambertMaterial({
  color: 0x89ffff,
  emissive: 0x147d90,
});
scene.add(new T.AmbientLight(0xcfffff, 1.2));
const sun = new T.DirectionalLight(0xffffff, 3);
sun.position.set(4, 5, 1);
scene.add(sun);
solid(new T.ConeGeometry(0.106, 0.23, 4), 0xffffff, 0, 2.46, 0);
solid(
  new T.TorusGeometry(0.43, 0.021, 6, 60),
  0x48fffa,
  0,
  0.04,
  0,
).rotation.x = Math.PI / 2;
// Terrain and the monument write the static depth buffer. Routes are overlays.
for (const child of scene.children) if (!child.isLine) child.layers.set(1);
const tags = [];
function tag(text, x, z, y = 0.9, cls = "") {
  const el = document.createElement("div");
  el.className = cls;
  el.innerHTML = text;
  $("#labels").append(el);
  tags.push([el, vec(x, y, z)]);
}
tag('<i data-lucide="landmark"></i>Obelisco', 0, 0, 2.6, "pin");
for (const [name, x, z] of city.districts) {
  tag(name.toUpperCase(), x, z, 1.5, "district");
  const option = new Option(name, name);
  $("#district").add(option);
}
$("#district").onchange = (e) => {
  e.target.blur();
  if (innerWidth < 700 && !$("#body").hidden) $("#collapse").click();
  const place = city.districts.find((a) => a[0] === e.target.value);
  if (!place) return reset();
  const [, x, z] = place;
  controls.target.set(x, 0, z);
  camera.position.copy(controls.target).add(vec(10, 20, 20));
  controls.update();
};
$("#center").onclick = () => {
  downtown();
  if (innerWidth < 700 && !$("#body").hidden) $("#collapse").click();
};
const modes = [
    "Autos",
    "Colectivos",
    "Subte",
    "Peatones",
    "Trambús T1",
    "Trenes",
  ],
  colors = ["#bfc4c9", "#ffaf57", "#b898ff", "#59ffac", "#ffe456", "#ff80b8"],
  groups = modes.map(() => new T.Group());
scene.add(...groups);
let time = 510,
  running = true,
  speed = 1,
  focus = "";
const lineColors = {
  A: "#53cdfc",
  B: "#ff5267",
  C: "#628cff",
  D: "#31ed9e",
  E: "#cf83ff",
  H: "#ffda44",
};
const lineGroups = {},
  serviceGroups = {};
let trainFocus = "";
function enabled(mode, key) {
  return (
    groups[mode].visible &&
    !(mode === 2 && focus && focus !== key) &&
    !(mode === 5 && trainFocus && trainFocus !== key)
  );
}
function stroke(points, color, parent, radius) {
  const curve = new T.CatmullRomCurve3(points, false, "catmullrom", 0);
  for (const [scale, opacity] of [
    [1, 1],
    [2, 0.2],
    [4, 0.08],
  ]) {
    const tube = solid(
      new T.TubeGeometry(
        curve,
        (points.length - 1) * 2,
        radius * scale,
        5,
        false,
      ),
      color,
      0,
      0,
      0,
      parent,
    );
    tube.material.setValues({
      fog: false,
      transparent: true,
      opacity: opacity * 0.39,
      depthTest: false,
      depthWrite: false,
    });
    tube.renderOrder = 3;
  }
}
const stationMeshes = [];
function drawLine(g, color, points, nodes) {
  stroke(points, color, g, 0.054);
  for (const [radius, tint, order] of [
    [0.19, color, 4],
    [0.115, "white", 5],
  ]) {
    const mesh = batch(g, nodes.length, tint, order, 0.55);
    mesh.geometry = new T.SphereGeometry(radius, 8, 5);
    mesh.userData.station = true;
    stationMeshes.push({ mesh, nodes, radius });
  }
}
for (const [line, list] of Object.entries(stations)) {
  const g = (lineGroups[line] = new T.Group());
  groups[2].add(g);
  const points = list.map(([, x, z]) => vec(x, -0.25, z));
  drawLine(g, lineColors[line], points, points);
}
for (const r of services) {
  const g = (serviceGroups[r.key] = new T.Group());
  groups[r.mode].add(g);
  drawLine(
    g,
    colors[r.mode],
    r.points.map(([x, z]) => vec(x, 0.045, z)),
    r.stations.map((s) => vec(s.x, 0.045, s.z)),
  );
}
const overlays = Object.values({ ...lineGroups, ...serviceGroups });
const geographyLayer = geography(scene, camera, controls, terrain.labels);
$("#heat").onclick = () => {
  const h = heatmap.mesh;
  h.visible = !h.visible;
  $("#heat").setAttribute("aria-pressed", h.visible);
  $("#scale").hidden = !h.visible;
};
const depthMap = cityDepth(renderer, scene, camera);
const fleets = createMobility(rand);
if (
  import.meta.env.DEV &&
  new URLSearchParams(location.search).get("prueba") === "aeroparque"
) {
  // Interrumpir solo la salida más reciente desde la cabecera de Aeroparque.
  let latest = -Infinity,
    unit;
  for (const a of fleets[4]) {
    const cycle = Math.floor((time + a.offset) / a.duration);
    const start = cycle * a.duration - a.offset;
    if (cycle % 2 && start > latest) {
      unit = a;
      latest = start;
    }
  }
  fireSchedule(fleets[4], Math.random, { unit, start: latest });
  advance(unit, time);
  controls.target.set(unit.x, 0, unit.z);
  camera.position.copy(controls.target).add(vec(1.4, 3.6, 1.8));
  controls.update();
}
const heatmap = createHeatmap(scene, fleets[3], () => (dirty = true));
const visible = [];
const tracking = tracker(
  camera,
  controls,
  renderer.domElement,
  (value) => {
    running = value;
    playback();
  },
  (value) => (time = value),
  () => time,
  () => (dirty = true),
);
function batch(parent, max, color, order, opacity = 1) {
  const mesh = new T.InstancedMesh(
    box,
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      opacity,
      fog: false,
    }),
    max,
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.count = 0;
  parent.add(mesh);
  return mesh;
}
const bodies = groups.map((g, m) =>
  batch(
    g,
    fleets[m].length + 2,
    m === 2 ? "#acb9d3" : colors[m],
    5,
    m === 2 ? 0.7 : 1,
  ),
);
const glass = batch(groups[0], fleets[0].length + 1, "#586877", 6);
const heads = batch(groups[3], 30000, "#d2ffed", 11);
heads.geometry = new T.SphereGeometry(0.5, 6, 5);
const panels = batch(groups[1], 3000, "#604b39", 7);
const tramGlass = batch(groups[4], 500, "#745938", 7),
  trainGlass = batch(groups[5], 1000, "#762251", 7);
const coaches = batch(groups[2], 2000, "#425370", 7, 0.7);
const boarding = batch(groups[3], 20000, "#50ffbb", 9);
const alighting = batch(groups[3], 20000, "#ffbc55", 9);
const stopSigns = routes.flatMap((r) =>
  r.stations.flatMap((s, i) =>
    [1, -1].map((side) => locate(r, s.d, side * 0.135)),
  ),
);
const signs = batch(groups[1], stopSigns.length, "#b2dded", 4);
const flags = batch(groups[1], stopSigns.length, "#ffb348", 5);
const door = batch(scene, 1, "#021327", 5),
  doorLight = batch(scene, 1, "#6dfff2", 6);
const crowds = crowdProps(groups[3], boarding.instanceMatrix.count);
const smoke = smokeEffect(groups[4], 1, batch, camera);
const batches = [
  smoke.mesh,
  ...crowds,
  signs,
  flags,
  door,
  doorLight,
  ...bodies,
  glass,
  heads,
  boarding,
  alighting,
  panels,
  coaches,
  tramGlass,
  trainGlass,
];

const matrix = new T.Matrix4(),
  frustum = new T.Frustum(),
  pos = vec();
for (const root of [
  ...overlays,
  routes.overlay,
  ...scene.children.filter((o) => o.isLine),
])
  depthMap.cache(root);
groups.forEach(depthMap.shade);
depthMap.shade(routes.overlay);
for (const layer of scene.children) if (layer.isLine) depthMap.shade(layer);
// A distancia, cada peatón ocupa apenas unos píxeles.
const dots = new Map();
for (const source of [bodies[3], boarding, alighting]) {
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    "position",
    new T.BufferAttribute(
      new Float32Array(source.instanceMatrix.count * 3),
      3,
    ).setUsage(T.DynamicDrawUsage),
  );
  const dot = new T.Points(
    geo,
    new T.PointsMaterial({
      color: source.material.color,
      size: 0.14,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  dot.renderOrder = source.renderOrder;
  dot.frustumCulled = false;
  dot.count = 0;
  groups[3].add(dot);
  depthMap.shade(dot);
  dots.set(source, dot);
}
const waiting = [];
const crowdMatrix = new T.Matrix4();
const sections = [];
scene.traverse((o) => {
  if (
    o.isLineSegments ||
    o.geometry?.type === "TubeGeometry" ||
    o.userData.surface
  )
    sections.push(cameraGeometry(o));
});
const markerBounds = new T.Sphere();
const visibleStops = [];
function updateMapVisibility(distance) {
  const scale = T.MathUtils.clamp(distance / 32, 1, 4);
  for (const update of sections) update(frustum, scale);
  for (const { mesh, nodes, radius } of stationMeshes) {
    markerBounds.radius = radius * scale;
    mesh.count = 0;
    for (const p of nodes) {
      markerBounds.center.copy(p);
      if (frustum.intersectsSphere(markerBounds))
        instance(mesh, mesh.count++, p.x, p.y, p.z, 1, 1, 1);
    }
    mesh.visible = mesh.count > 0;
    upload(mesh);
  }
  visibleStops.length = 0;
  for (const s of railStops) {
    if (frustum.containsPoint(pos.set(s.x, s.mode === 2 ? -0.25 : 0.045, s.z)))
      visibleStops.push(s);
  }
}
const tiles = [pathTiles(fleets[0]), null, null, pathTiles(fleets[3])];
const streetLists = [[], null, null, []];
let cameraRevision = 0;
const stopRange = new T.Sphere(pos, 8.5);
function drawFleet(t, distance) {
  routes.overlay.visible = groups[1].visible;
  visible.length = 0;

  batches.forEach((mesh) => (mesh.count = 0));
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(
    matrix
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .premultiply(crop),
  );
  const moved = !previousView.equals(matrix);
  if (moved) updateMapVisibility(distance);
  cullBuildings(distance);
  const near = distance * 1.09,
    far = Math.min(range.value.y, distance * 1.65 + 1.6);
  const subject = tracking.subject;
  function emit(a) {
    if (a.inside || a.onboard || !frustum.containsPoint(pos.set(a.x, a.y, a.z)))
      return;
    const z = viewDepth(a.x, a.y, a.z);
    if (a !== subject && a !== tracking.current && z > near) {
      if (z > far || !keep(a.id, (far - z) / (far - near))) return;
    }
    visible.push(a);
    if (a.burning) smoke.draw(a, distance);
    const m = a.m;
    const mesh = a.transfer
      ? a.elapsed + a.begin < a.offAt
        ? boarding
        : alighting
      : bodies[m];
    const s = Math.max(1, Math.min(distance / 32, m === 2 || m >= 4 ? 4 : 2.1));
    if (m === 3 && distance >= 16 && !a.entry) {
      const dot = dots.get(mesh);
      dot.geometry.attributes.position.setXYZ(dot.count++, a.x, a.y, a.z);
      return;
    }
    const entering = 1 - Math.max(0, (a.entry || 0) - 0.5) * 2;
    const w = [0.068, 0.092, 0.13, 0.043, 0.105, 0.155][m] * s;
    instance(
      mesh,
      mesh.count++,
      a.x,
      a.y,
      a.z,
      w,
      m === 3 ? (distance < 16 ? 0.055 : 0.088) : w * 0.8,
      [0.19, 0.3, 0.55, 0.043, 0.42, 1.05][m] * s * entering,
      a.angle,
    );
    if (distance < 55 && entering > 0.5) {
      if (m === 0)
        instance(
          glass,
          glass.count++,
          a.x,
          a.y + 0.035,
          a.z,
          0.053,
          0.027,
          0.115,
          a.angle,
        );
      if (m === 1 || m === 2 || m >= 4) {
        const windows =
          m === 4
            ? tramGlass
            : m === 5
              ? trainGlass
              : m === 1
                ? panels
                : coaches;
        for (const k of m === 5 ? [-2, -1, 0, 1, 2] : [-1, 1]) {
          const offset = k * (m === 5 ? 0.195 : m === 1 ? 0.094 : 0.145);
          instance(
            windows,
            windows.count++,
            a.x + Math.sin(a.angle) * offset,
            a.y + (m === 5 ? 0.063 : 0.042),
            a.z + Math.cos(a.angle) * offset,
            m === 4 ? 0.094 : m === 5 ? 0.148 : m === 1 ? 0.074 : 0.129,
            0.023,
            m === 1 ? 0.057 : 0.028,
            a.angle,
          );
        }
      }
      if (m === 3 && distance < 16) {
        instance(
          heads,
          heads.count++,
          a.x,
          a.y + 0.046,
          a.z,
          0.035,
          0.036,
          0.035,
        );
      }
    }
  }
  const thresholds = detail(distance);
  const showRiders = groups[3].visible && thresholds[3] > 0;
  function stopInView(s) {
    if (s.revision === cameraRevision) return s.inView;
    s.revision = cameraRevision;
    pos.set(s.x, 0, s.z);
    return (s.inView =
      viewDepth(s.x, 0, s.z) < far + stopRange.radius &&
      frustum.intersectsSphere(stopRange));
  }
  // Las filas pertenecen a una salida y un sentido específicos.
  function enqueue(a) {
    if (a === tracking.current || a === subject?.original) {
      samplePassenger(a, t - a.start);
      emitRider(a);
      return;
    }
    if (!keep(a.id, thresholds[3])) return;
    const rowSize = a.rail ? 27 : 12;
    const index =
      Math.floor(a.queueIndex / rowSize) * 5 +
      Math.floor((a.queueIndex % rowSize) / 6);
    const rows = (a.board.rows ??= []);
    let row = rows[index];
    if (!row) {
      row = rows[index] = [];
      waiting.push(row);
    } else if (!row.length) waiting.push(row);
    row.push(a);
  }
  function drawQueues() {
    crowdMatrix.makeRotationFromQuaternion(camera.quaternion);
    for (const row of waiting) {
      const n = row.length;
      const a = row[n >> 1];
      row.length = 0;
      samplePassenger(a, t - a.start);
      if (n === 1) {
        emitRider(a);
        continue;
      }
      if (!frustum.containsPoint(pos.set(a.x, a.y, a.z))) continue;
      const z = viewDepth(a.x, a.y, a.z);
      if (z > far || (z > near && !keep(a.id, (far - z) / (far - near))))
        continue;
      const mesh = crowds[n - 2];
      if (mesh.count >= mesh.instanceMatrix.count) {
        emitRider(a);
        continue;
      }
      crowdMatrix.setPosition(a.x, a.y, a.z);
      mesh.setMatrixAt(mesh.count++, crowdMatrix);
      a.groupWidth = n * 0.048;
      visible.push(a);
    }
    waiting.length = 0;
  }
  function emitRider(a) {
    if (
      a === subject?.original ||
      (subject?.vehicle === a.vehicle &&
        subject?.id === a.id &&
        subject.run?.cycle === a.run?.cycle &&
        a.transfer === subject.transfer)
    )
      return;
    if (a === tracking.current || keep(a.id, thresholds[3])) emit(a);
  }

  if (moved) {
    cameraRevision++;
    for (const m of [0, 3]) {
      const list = streetLists[m];
      list.length = 0;
      if (!thresholds[m]) continue;
      for (const cell of tiles[m]) {
        if (!frustum.intersectsBox(cell.bounds)) continue;
        for (const a of cell.actors) {
          if (a !== tracking.current && !keep(a.id, thresholds[m])) continue;
          const b = a.bounds;
          extents.min.set(b[0], 0, b[1]);
          extents.max.set(b[2], 0.2, b[3]);
          if (frustum.intersectsBox(extents)) list.push(a);
        }
      }
    }
  }
  for (const [m, fleet] of fleets.entries()) {
    const list = streetLists[m] ?? fleet;
    if (!groups[m].visible) continue;
    for (const a of list) {
      if (!a.bounds && tracking.current !== a && !keep(a.id, thresholds[m]))
        continue;
      a.active = active(a, t);
      if (!a.active || !enabled(m, a.r.key)) continue;
      advance(a, t);

      if (a !== subject?.original) emit(a);
      if (showRiders && (m === 1 || m === 2 || m >= 4))
        transitPassengers(a, t, stopInView, emitRider, enqueue);
    }
  }

  drawQueues();
  if (subject) emit(subject);
  if (distance < 35 && groups[1].visible)
    for (const s of stopSigns) {
      if (!frustum.containsPoint(pos.set(s.x, 0.1, s.z))) continue;
      instance(signs, signs.count++, s.x, 0.075, s.z, 0.022, 0.15, 0.022);
      instance(flags, flags.count++, s.x, 0.162, s.z, 0.063, 0.045, 0.063);
    }
  const selected = tracking.current;
  if (selected?.destination && distance < 25) {
    const a = selected,
      p = a.destination;
    const x = p.x - p.side * Math.cos(p.angle) * (p.depth / 2 + 0.004);
    const z = p.z + p.side * Math.sin(p.angle) * (p.depth / 2 + 0.004);
    const width = a.m === 0 ? 0.106 : 0.052;
    if (frustum.containsPoint(pos.set(x, 0.05, z))) {
      instance(door, 0, x, 0.044, z, 0.012, 0.088, width, p.angle);
      instance(doorLight, 0, x, 0.092, z, 0.018, 0.009, width + 0.012, p.angle);
      door.count = doorLight.count = 1;
    }
  }
  for (const dot of dots.values()) {
    dot.visible = dot.count > 0;
    if (!dot.visible) continue;
    const attr = dot.geometry.attributes.position;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, dot.count * 3);
    attr.needsUpdate = true;
    dot.geometry.setDrawRange(0, dot.count);
    dot.count = 0;
  }
  batches.forEach(upload);
  heatmap.update(Math.floor(t));
  tracking.update(visible);
  return moved;
}
let totalsKey = "";
function passengers(t) {
  const key = [
    Math.floor(t / 15),
    focus,
    trainFocus,
    ...groups.map((g) => g.visible),
  ].join("/");
  if (key === totalsKey) return;
  totalsKey = key;
  const bin = Math.floor(t / 15),
    totals = [0, 0];
  for (const s of stops) {
    if (!enabled(s.mode, s.line)) continue;
    totals[0] += s.ins[bin];
    totals[1] += s.outs[bin];
  }
  const text = totals.map((v) => Math.round(v).toLocaleString("es-AR"));
  $("#in").textContent = text[0];
  $("#out").textContent = text[1];
  $("#interval").textContent = [bin, bin + 1]
    .map(
      (b) =>
        String(Math.floor(b / 4) % 24).padStart(2, "0") +
        ":" +
        String((b % 4) * 15).padStart(2, "0"),
    )
    .join("–");
}
modes.forEach((name, i) => {
  const row = document.createElement("button");
  row.className = "row on";
  row.setAttribute("aria-pressed", true);
  row.innerHTML =
    '<span class="icon" style="color:' +
    colors[i] +
    '"><i data-lucide="' +
    [
      "car-front",
      "bus-front",
      "train-front",
      "footprints",
      "tram-front",
      "train-front",
    ][i] +
    '"></i></span>' +
    name +
    '<span class="visibility"><i data-lucide="eye"></i><i data-lucide="eye-off"></i></span>';
  row.onclick = () => {
    tracking.close();
    const enabled = (groups[i].visible = !groups[i].visible);
    depthMap.invalidate();
    row.classList.toggle("on", enabled);
    row.setAttribute("aria-pressed", enabled);
    updateCount();
  };
  $("#rows").append(row);
});
function updateCount() {
  $("#count").textContent =
    groups.filter((g) => g.visible).length + " / " + groups.length;
}
updateCount();
function select(line) {
  tracking.close();
  if (!groups[2].visible) $("#rows").children[2].click();
  depthMap.invalidate();
  focus = line;
  for (const key in lineGroups) {
    lineGroups[key].visible = !line || key === line;
    $("#line" + key).className = !line ? "" : key === line ? "selected" : "dim";
  }
  $("#details").textContent = "";
  if (!line) return reset();
  frameRoute(stations[line], $("#details"));
}
function frameRoute(list, details) {
  const bounds = new T.Box3().setFromPoints(
    list.map(([, x, z]) => vec(x, 0, z)),
  );
  const size = bounds.getSize(vec()),
    distance =
      Math.max(size.x / camera.aspect, size.z) *
      (innerWidth < 700 ? 1.65 : 1.96);
  if (innerWidth < 700 && !$("#body").hidden) $("#collapse").click();
  controls.target.copy(bounds.getCenter(vec()));
  if (innerWidth >= 900) controls.target.x -= distance * 0.076 * camera.aspect;
  camera.position.copy(controls.target).add(vec(0, distance, distance * 0.35));
  controls.update();
  details.textContent =
    list[0][0] + " ↔ " + list.at(-1)[0] + " · " + list.length + " paradas";
}
for (const key in lineColors) {
  const b = document.createElement("button");
  b.textContent = key;
  b.id = "line" + key;
  b.title = "Línea de subte " + key;
  b.style.setProperty("--c", lineColors[key]);
  b.onclick = () => select(key === focus ? "" : key);
  $("#lines").append(b);
}
const selector = $("#service");
for (const r of services) selector.add(new Option(r.name, r.key));
selector.onchange = () => {
  tracking.close();
  selector.blur();
  const r = services.find((r) => r.key === selector.value);
  depthMap.invalidate();
  trainFocus = r?.mode === 5 ? r.key : "";
  for (const s of services)
    serviceGroups[s.key].visible =
      s.mode !== 5 || !trainFocus || s.key === trainFocus;
  const details = $("#serviceDetails");
  details.textContent = "";
  if (!r) return reset();
  if (!groups[r.mode].visible) $("#rows").children[r.mode].click();
  frameRoute(
    r.stations.map((s) => [s.name, s.x, s.z]),
    details,
  );
};
$("#all").onclick = () => select("");
$("#home").onclick = () => {
  tracking.close();
  reset();
};
for (const id of ["district", "center"])
  $("#" + id).addEventListener("click", tracking.close);

$("#north").onclick = () => {
  const r = camera.position.distanceTo(controls.target);
  camera.position.copy(controls.target).add(vec(0, r * 0.8, r * 0.6));
  controls.update();
};
for (const id of ["plus", "minus"])
  $("#" + id).onclick = () => {
    camera.position
      .sub(controls.target)
      .multiplyScalar(id === "plus" ? 0.72 : 1.38)
      .add(controls.target);
    controls.update();
  };
$("#city").onclick = () => ($("#cities").hidden = !$("#cities").hidden);
$("#ba").onclick = () => {
  $("#cities").hidden = true;
  select("");
};
$("#info").onclick = () => $("dialog").showModal();
$("#close").onclick = () => $("dialog").close();
$("#full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
$("#collapse").onclick = () => {
  const hidden = ($("#body").hidden = !$("#body").hidden);
  updateCrop();
  $("#collapse svg:last-child").style.transform = hidden
    ? "rotate(180deg)"
    : "";
};
$("#bars").innerHTML = Array.from(
  { length: 96 },
  (_, i) => '<i style="height:' + profile[i] * 98 + '%"></i>',
).join("");
const slider = $("input");
slider.oninput = () => {
  tracking.close();
  time = +slider.value;
};
$("#speed").onclick = () => {
  speed = { 1: 5, 5: 15, 15: 60, 60: 1 }[speed];
  $("#speed").textContent = speed + "×";
};
function playback() {
  $("#status").classList.toggle("paused", !running);
  $("#status").textContent = running
    ? "Simulación en curso"
    : "Simulación en pausa";
  $("#play").title = running ? "Pausar" : "Reanudar";
  $("#play").innerHTML =
    '<i data-lucide="' + (running ? "pause" : "play") + '"></i>';
  createIcons({ icons });
}
$("#play").onclick = () => {
  if (!running && tracking.subject?.burning && !tracking.following)
    tracking.close();
  running = !running;
  playback();
};
playback();
if (innerWidth < 700 || innerHeight < 550) $("#collapse").click();
let dirty = true;
controls.addEventListener("change", () => (dirty = true));
window.addEventListener("resize", () => (dirty = true));
document.addEventListener("click", () => (dirty = true));
slider.addEventListener("input", () => (dirty = true));
let last = performance.now(),
  minute = -1;
const tooltip = document.createElement("section");
tooltip.id = "station";
tooltip.hidden = true;
document.body.append(tooltip);
let pointer = null;
renderer.domElement.addEventListener("pointermove", (e) => {
  pointer = [e.clientX, e.clientY];
  dirty = true;
});
renderer.domElement.addEventListener("pointerleave", () => {
  pointer = null;
  tooltip.hidden = true;
});
const railStops = stops.filter((s) => s.line !== "Bus");
function inspect() {
  tooltip.hidden = true;
  if (!pointer) return;
  let closest = 14;
  const bin = Math.floor(time / 15);
  visibleStops.forEach((s) => {
    if (!enabled(s.mode, s.line)) return;
    const v = vec(s.x, s.mode === 2 ? -0.25 : 0.045, s.z).project(camera);
    const d = Math.hypot(
      ((v.x + 1) * innerWidth) / 2 - pointer[0],
      ((1 - v.y) * innerHeight) / 2 - pointer[1],
    );
    if (v.z > 1 || d >= closest) return;
    closest = d;
    const name =
      s.name ?? stations[s.line].find(([, x, z]) => x === s.x && z === s.z)[0];
    tooltip.textContent =
      s.line +
      " · " +
      name +
      "\n" +
      $("#interval").textContent +
      "\n" +
      Math.round(s.ins[bin]) +
      " suben · " +
      Math.round(s.outs[bin]) +
      " bajan (est.)";
    tooltip.style.left =
      Math.max(0, Math.min(innerWidth - 252, pointer[0] + 15)) + "px";
    tooltip.style.top =
      Math.max(0, Math.min(innerHeight - 110, pointer[1] + 15)) + "px";
    tooltip.hidden = false;
  });
}
const held = new Set();
window.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || $("dialog").open) return;
  if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) {
    held.add(e.code);
    e.preventDefault();
  }
});
window.addEventListener("keyup", (e) => held.delete(e.code));
window.addEventListener("blur", () => held.clear());
let previousMotion = false,
  fastPreview = false;
function frame(now) {
  const interval = Math.max(0, now - last);
  if (held.size && !tracking.following && !$("dialog").open) {
    const x = held.has("KeyD") - held.has("KeyA"),
      z = held.has("KeyS") - held.has("KeyW");
    const step = vec(x, 0, z)
      .normalize()
      .applyAxisAngle(vec(0, 1, 0), controls.getAzimuthalAngle())
      .multiplyScalar(
        Math.min(0.1, interval / 1000) * controls.getDistance() * 0.48,
      );
    controls.target.add(step);
    camera.position.add(step);
    controls.update();
    dirty = true;
  }

  const dt = running ? (Math.min(0.25, interval / 1000) * speed) / 10 : 0;
  if (tracking.following) tracking.step(dt);
  else if (running) time = (time + dt) % 1440;
  last = now;
  if (!running && !dirty) return requestAnimationFrame(frame);
  dirty = false;
  if (minute !== Math.floor(time)) {
    minute = Math.floor(time);
    slider.value = minute;
    $("#clock").textContent = [Math.floor(minute / 60), minute % 60]
      .map((x) => String(x).padStart(2, "0"))
      .join(":");
    $("#track").style.setProperty("--progress", (minute / 1439) * 100 + "%");
  }
  const distance = controls.getDistance();
  range.value.set(...focusRange(distance));
  flat.value = T.MathUtils.smoothstep(distance, 32, 78);
  overview.material.opacity = T.MathUtils.smoothstep(distance, 10, 22);
  overview.visible = overview.material.opacity > 0;
  detailed.visible = distance < 88;
  passengers(time);
  const moved = drawFleet(time, distance);
  geographyLayer.drawNames(tracking.subject !== null, frustum, clip);
  scene.fog.density = Math.min(0.015, 0.74 / distance);
  // Solo bajar resolución del terreno si la cámara sigue en movimiento
  // y se excede el presupuesto de tiempo. Restaurar al detenerse, incluso en pausa.
  if (!moved) fastPreview = false;
  else if (previousMotion && interval > 32) fastPreview = true;
  previousMotion = moved;
  if (fastPreview) dirty = true;
  depthMap.render(matrix, distance, fastPreview, clip);
  inspect();
  if (!moved) return requestAnimationFrame(frame);
  const target = controls.target;
  const coord = (v) => Math.abs(v).toFixed(4).replace(".", ",") + "°";
  $("#coordinates").textContent =
    coord(-34.60374 - target.z / 1110) +
    " S   " +
    coord(-58.38157 + target.x / 916) +
    " O";
  const metresPerPixel =
    (distance * 200) / (camera.projectionMatrix.elements[5] * innerHeight);
  const scale = [1, 2, 5]
    .map((v) => v * 10 ** Math.floor(Math.log10(metresPerPixel * 100)))
    .filter((v) => v <= metresPerPixel * 100)
    .at(-1);
  $("#ruler").style.width = scale / metresPerPixel + "px";
  $("#ruler").textContent = scale >= 1000 ? scale / 1000 + " km" : scale + " m";
  $("#north svg").style.transform =
    "rotate(" + controls.getAzimuthalAngle() + "rad)";
  for (const [el, p] of tags) {
    const v = p.clone().project(camera);
    el.hidden =
      !frustum.containsPoint(p) ||
      v.z > 1 ||
      v.z < -1 ||
      viewDepth(p.x, p.y, p.z) > distance * 1.55 ||
      (el.className === "pin"
        ? distance > 58
        : distance < 9 ||
          (distance > 100 &&
            ![
              "PALERMO",
              "VILLA LUGANO",
              "BELGRANO",
              "FLORES",
              "BARRACAS",
              "VILLA DEVOTO",
              "CABALLITO",
              "RETIRO",
            ].includes(el.textContent)));
    if (el.hidden && innerWidth >= 700) continue;
    el.style.left = (1 + v.x) * 50 + "%";
    el.style.top = (1 - v.y) * 50 + "%";
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
