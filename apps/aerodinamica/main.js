import "@fontsource-variable/space-grotesk/index.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./style.css";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createIcons,
  Wind,
  Pause,
  Play,
  RotateCcw,
  CircleHelp,
  Scan,
  Mouse,
  Upload,
  SlidersHorizontal,
  Layers,
} from "lucide";
import { names, model, normalize } from "./models.js";
import { globe } from "./globe.js";
import { createFluid } from "./fluid.js";
import { createFlow } from "./flow.js";
import { createImpact, dynamicPressure } from "./impact.js";
import { load } from "./import.js";

const $ = (id) => document.getElementById(id);
const icons = () =>
  createIcons({
    icons: {
      Wind,
      Pause,
      Play,
      RotateCcw,
      CircleHelp,
      Scan,
      Mouse,
      Upload,
      SlidersHorizontal,

      Layers,
    },
  });
icons();
const view = $("view"),
  scene = new T.Scene(),
  camera = new T.PerspectiveCamera(38, 1, 0.1, 80);
function message(text) {
  $("message").textContent = text;
  $("message").hidden = !text;
}
if (!document.createElement("canvas").getContext("webgl2"))
  message("Necesitás WebGL 2. Activá la aceleración gráfica del navegador.");
const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
view.append(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
let redraw = true;
controls.addEventListener("change", () => {
  redraw = true;
});
controls.enablePan = false;
controls.minDistance = 3;
controls.maxDistance = 19;
controls.maxPolarAngle = Math.PI * 0.69;
function home() {
  camera.position
    .set(-4.1, 2.2, 8.35)
    .setLength(Math.max(7.85, 7.1 / camera.aspect));
  controls.update();
}
$("home").onclick = home;
function resize() {
  redraw = true;
  camera.aspect = view.clientWidth / view.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(view.clientWidth, view.clientHeight);
  home();
}
new ResizeObserver(resize).observe(view);
const key = new T.DirectionalLight(0xffffff, 2.35),
  rim = new T.DirectionalLight(0xe3f2ff, 2.6);
key.position.set(-5, 7, 3);
rim.position.set(1, 4, -5);
scene.add(key, rim, new T.HemisphereLight(0xfffaff, 0xb0aec9, 1.53));
const models = await Promise.all(names.map((_, i) => model(i)));
const objects = names.map((name, i) => {
  const object = normalize(models[i]);
  scene.add(object);
  camera.position.set(-4, 3, 8).setLength(7);
  if (i === 3 || i === 5) camera.position.set(-3, 1, 7);
  if (i === 4) camera.position.set(-1, 2.3, 6).setLength(5.3);
  controls.update();
  renderer.setSize(258, 180);
  camera.aspect = 258 / 180;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const btn = document.createElement("button");
  btn.innerHTML =
    '<img alt="" src="' + renderer.domElement.toDataURL() + '">' + name;
  btn.onclick = () => select(object, btn);
  $("upload").before(btn);
  scene.remove(object);
  return object;
});
resize();
const grid = new T.GridHelper(36, 60, 0x8ca8c1, 0xb9cfe1);
grid.material.transparent = true;
grid.material.opacity = 0.42;
scene.add(grid);
const canvas = document.createElement("canvas");
canvas.width = canvas.height = 128;
const ctx = canvas.getContext("2d"),
  gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
gradient.addColorStop(0, "#17355a44");
gradient.addColorStop(1, "#01050b00");
ctx.fillStyle = gradient;
ctx.fillRect(0, 0, 128, 128);
const shadow = new T.Mesh(
  new T.PlaneGeometry(5, 3),
  new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
  }),
);
shadow.rotation.x = -Math.PI / 2;
scene.add(shadow);
const impact = createImpact(renderer, scene);
const flow = createFlow(scene);
const fluid = createFluid();
let transient = false,
  restart = true,
  wind;
const drawGlobe = globe($("dial"), camera, (a, e) => {
  $("angle").value = a;
  $("elevation").value = e;
  dirty = true;
  update();
});

let current,
  paused = false,
  elapsed = 0,
  dirty = true,
  request = 0;
function select(object, button) {
  request++;
  flow.setModel(object);
  if (current) {
    scene.remove(current);
    if (!objects.includes(current))
      current.traverse((m) => {
        m.geometry?.dispose();
      });
  }
  impact.setup(object);
  restart = true;
  current = object;
  let triangles = 0;
  object.traverse((m) => {
    if (m.isMesh)
      triangles +=
        (m.geometry.index || m.geometry.attributes.position).count / 3;
  });
  $("triangles").textContent =
    triangles.toLocaleString("es-AR") + " triángulos";
  $("name").textContent = button.textContent.trim();

  scene.add(object);
  grid.position.y = new T.Box3().setFromObject(object, true).min.y - 0.15;
  shadow.position.y = grid.position.y + 0.01;
  document
    .querySelectorAll("nav button")
    .forEach((b) => b.classList.toggle("active", b === button));
  dirty = true;
  message("");
}
select(objects[0], document.querySelector("nav button"));
$("upload").onclick = () => $("file").click();
$("upload").title = "Importar GLB, OBJ o STL";
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  const token = ++request;
  message("Procesando " + file.name + "…");
  try {
    const obj = normalize(await load(file));
    if (token !== request) return;
    select(obj, $("upload"));
    $("upload").title = file.name;
    $("name").textContent = file.name;
  } catch (err) {
    if (token === request)
      message(
        err.message.length < 85 ? err.message : "No se pudo leer el archivo.",
      );
  }
};
const value = (id) => Number($(id).value);
function update() {
  redraw = true;

  for (const [id, suffix] of Object.entries({
    speed: " km/h",
    gust: " %",
  })) {
    const el = $(id);
    el.style.setProperty(
      "--fill",
      ((el.value - el.min) / (el.max - el.min)) * 100 + "%",
    );
    document.querySelector("label[for=" + id + "] b").textContent =
      el.value + suffix;
  }

  impact.uniforms.heat.value = $("heat").checked;
  impact.edges.visible = $("mesh").checked;
  $("scale").hidden = !$("heat").checked;
  grid.visible = $("grid").checked;
  for (const id of ["dots", "lines"])
    flow.uniforms[id].value = Number($(id).checked);
  flow.stream.visible =
    value("speed") > 0 &&
    (transient || $("lines").checked || $("dots").checked);
  $("windKey").hidden = !flow.stream.visible;
  for (const id of ["lines", "dots"]) $(id).parentElement.hidden = transient;
  $("fluid").setAttribute("aria-pressed", transient);
  $("steady").setAttribute("aria-pressed", !transient);
}
for (const el of document.querySelectorAll("aside input"))
  el.oninput = () => {
    if (el.type === "number") {
      if (!el.value || !el.validity.valid) return;
      dirty = true;
    }
    update();
  };
update();
for (const id of ["angle", "elevation"]) {
  const el = $(id);
  el.onblur = () => {
    el.value = el.value
      ? Math.min(+el.max, Math.max(+el.min, Math.round(+el.value)))
      : el.defaultValue;
    dirty = true;
    update();
  };
  el.onkeydown = (e) => {
    if (e.key === "Enter") el.blur();
  };
}
function mode(active) {
  if (transient === active) return;
  transient = active;
  restart = dirty = true;
  update();
}
$("fluid").onclick = () => mode(true);
$("steady").onclick = () => mode(false);
$("pause").onclick = () => {
  paused = !paused;

  $("pause").innerHTML = paused
    ? '<i data-lucide="play"></i><span>Reanudar</span>'
    : '<i data-lucide="pause"></i><span>Pausar</span>';
  $("pause").ariaLabel = paused ? "Reanudar" : "Pausar";
  icons();
};
$("reset").onclick = () => {
  document.querySelectorAll("aside input").forEach((el) => {
    el.value = el.defaultValue;
    el.checked = el.defaultChecked;
  });
  if (paused) $("pause").click();
  mode(false);
  elapsed = flow.uniforms.time.value = 0;
  dirty = true;
  update();
  home();
};
const dialog = document.querySelector("dialog");
$("help").onclick = () => dialog.showModal();
$("close").onclick = () => dialog.close();
let last = performance.now();
const readout = $("instant");
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (paused && !dirty && !redraw) return;
  if (redraw || dirty) drawGlobe(value("angle"), value("elevation"));
  redraw = false;
  let retrace = dirty;
  if (dirty) {
    wind = flow.trace(value("angle"), value("elevation"), transient);
    impact.project(wind);
    if (transient && (restart || paused)) fluid.reset(current, wind);
    restart = false;
    dirty = false;
  }
  if (!paused) elapsed += dt;
  const gust = 0.65 * Math.sin(elapsed * 2.5) + 0.35 * Math.sin(elapsed * 5.7);
  const speed = value("speed") * (1 + (gust * value("gust")) / 100);
  const pressure = dynamicPressure(speed);
  const max = dynamicPressure(value("speed") * (1 + value("gust") / 100));
  impact.uniforms.strength.value = max ? pressure / max : 0;
  const unit = max < 4 ? 2 : 0;
  const write = (id, text) => {
    if ($(id).textContent !== text) $(id).textContent = text;
  };
  write("pressure", pressure.toFixed(unit) + " Pa");
  for (let i = 1; i <= 4; i++) write("tick" + i, ((max * i) / 4).toFixed(unit));
  $("scale").hidden = !$("heat").checked || !max;
  const display = Math.round(speed) + " km/h";
  if (readout.textContent !== display) readout.textContent = display;
  if (!paused) flow.uniforms.time.value += (dt * speed) / 54;
  if (transient) {
    if (!paused && flow.stream.visible && fluid.step(wind, (dt * speed) / 32))
      retrace = true;
    if (retrace) flow.integrate(fluid.sample);
  }
  renderer.render(scene, camera);
});
