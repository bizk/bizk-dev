import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import {
  createMobility,
  advance,
  active,
  sampleTransit,
  transitPassengers,
  samplePassenger,
  sampleStreet,
  detail,
} from "./mobility.js";
import { fireSchedule } from "./incidents.js";
import { joinFronts } from "./frontage.js";
const lot = {
  x: 0,
  z: 0,
  d: 0,
  angle: 0,
  front: 0.14,
  width: 0.18,
  height: 0.24,
  depth: 0.2,
};
const next = { ...lot, d: 0.192, z: 0.192 };
const merged = joinFronts([lot, next, { ...next, d: 0.384, z: 0.384 }]);
assert.equal(merged.length, 1);
assert(Math.abs(merged[0].width - 0.564) < 1e-6);
assert.equal(lot.width, 0.18);
for (const change of [
  { height: 0.25 },
  { angle: 0.2 },
  { depth: 0.21 },
  { front: 0.15 },
  { d: 0.21, z: 0.21 },
]) {
  assert.equal(joinFronts([lot, { ...next, ...change }]).length, 2);
}
const fleets = createMobility(Math.random);
// Forzar conflictos entre todas las salidas y recorrer el día en ambos sentidos.
const trams = fleets[4].map((a) => ({ ...a }));
fireSchedule(trams, () => 0.05);
assert(trams.every((a) => !a.incidents.length));
fireSchedule(trams, () => 0.04999);
const events = trams.flatMap((a) => a.incidents).sort((a, b) => a.at - b.at);
assert(events.length > 10);
for (const [i, e] of events.entries()) {
  assert.equal(e.end, e.at + 60);
  if (i) assert(e.at >= events[i - 1].end);
}
function stopped(t) {
  return trams.filter((a) => {
    if (!active(a, t)) return false;
    advance(a, t);
    return a.burning;
  });
}
for (const event of events.toReversed()) {
  const unit = trams.find((a) => a.incidents.includes(event));
  assert(!stopped(event.end % 1440).includes(unit));
  assert.deepEqual(stopped(event.at), [unit]);
  const halt = unit.call;
  assert(halt.fire && halt.on === 0);
  const position = [unit.x, unit.z];
  assert.deepEqual(stopped((event.end - 0.001) % 1440), [unit]);
  assert.deepEqual([unit.x, unit.z], position);
  assert.equal(unit.load, 0);
  assert(!stopped(event.at - 0.001).includes(unit));
}
for (let t = 0; t < 1440; t++) assert(stopped(t).length <= 1);
const late = trams.find((a) => a.incidents.some((e) => e.end > 1440));
assert(late && stopped(0).includes(late));
for (const mode of [1, 2, 4]) {
  let joined = 0;
  for (const v of fleets[mode]) {
    const waiting = new Set();
    transitPassengers(
      v,
      510,
      () => true,
      (a) => {
        if (a.phase.startsWith("Esperando")) waiting.add(a);
      },
    );
    transitPassengers(
      v,
      510,
      () => true,
      (a) => assert(!waiting.has(a)),
      (a) => {
        assert(waiting.delete(a));
        if (!joined) {
          const person = { ...a };
          samplePassenger(person, person.boardAt + 0.07 - person.begin);
          assert(person.onboard);
          samplePassenger(person, person.duration);
          assert(person.inside);
        }
        joined++;
      },
    );
    assert.equal(waiting.size, 0);
  }
  assert(joined > 0);
}

for (const a of [...fleets[0], ...fleets[3]]) {
  advance(a, 510);
  assert(!a.calls);
  assert(a.load <= a.capacity);
}
for (const vehicle of [
  ...fleets[1],
  ...fleets[2],
  ...fleets[4],
  ...fleets[5],
]) {
  advance(vehicle, 510);
  for (const c of vehicle.calls) {
    assert(c.load >= 0 && c.load <= vehicle.capacity);
    for (const phase of [0.25, 0.75]) {
      sampleTransit(
        vehicle,
        c.at + vehicle.r.dwell * phase,
        vehicle.reverse,
        vehicle.start,
      );
    }
  }
  assert.equal(vehicle.calls.at(-1).load, 0);
}

assert.deepEqual(detail(8), [1, 1, 1, 1, 1, 1]);
assert.deepEqual(detail(48), [1, 1, 1, 0, 1, 1]);
assert(detail(160)[0] < detail(160)[1] && detail(160)[1] < 1);
for (const a of [...fleets[0], ...fleets[3]]) {
  for (const reverse of [false, true]) {
    sampleStreet(a, a.duration, reverse);
    assert(a.inside);
    assert(
      Math.hypot(a.x - a.destination.x, a.z - a.destination.z) <
        a.destination.depth / 2,
    );
  }
}
for (const mode of [1, 2, 4, 5]) {
  const phases = new Set();
  let rider;
  for (let t = 510; t < (mode >= 4 ? 518 : 511); t += mode >= 4 ? 0.2 : 1)
    for (const bus of fleets[mode])
      transitPassengers(
        bus,
        t,
        () => true,
        (a) => {
          phases.add(a.phase);
          assert(Number.isFinite(a.x + a.y + a.z));
          assert(a.exit.at > a.board.at);
          if (a.phase.startsWith("Esperando"))
            assert.equal(a.y < 0, mode === 2);

          rider ??= { ...a };
        },
      );
  assert([...phases].some((p) => p.startsWith("Esperando")));
  for (const phase of [
    mode === 1 || mode === 4
      ? "Caminando a la parada"
      : "Caminando a la estación",
    "Subiendo",
    "Bajando",
    mode === 1 || mode === 4
      ? "Caminando desde la parada"
      : "Caminando desde la estación",
  ])
    assert(phases.has(phase));
  samplePassenger(rider, rider.boardAt + 0.07 - rider.begin);
  assert(rider.onboard);
  samplePassenger(rider, rider.duration);
  assert(rider.inside);
  assert(
    Math.hypot(rider.x - rider.destination.x, rider.z - rider.destination.z) <
      rider.destination.depth / 2,
  );
  if (mode === 2)
    assert(
      phases.has("Bajando al andén") && phases.has("Saliendo de la estación"),
    );
}

const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({ viewport: { width: 1360, height: 840 } });
  const errors = [];
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  await p.goto(process.env.APP_URL || "http://localhost:5173");
  const click = (id) =>
    p.evaluate((id) => document.querySelector("#" + id).click(), id);
  await click("play");
  await click("heat");
  await p.screenshot({ path: "/tmp/heat.jpg" });
  await click("heat");
  for (const [service, i, kind] of [
    ["Trambús T1", 6, "Trambús"],
    ["Sarmiento", 7, "Tren"],
  ]) {
    await p.selectOption("#service", service);
    await p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await p.evaluate((i) => document.querySelectorAll(".pick")[i].click(), i);
    assert((await p.innerText("#identity")).startsWith(kind));
    assert.equal(await p.innerText("#route"), service);
    await click("replay");
    await p.waitForFunction(
      () => document.querySelector("#follow").textContent === "Dejar de seguir",
    );
    await click("play");
    await p.screenshot({ path: "/tmp/service" + i + ".jpg" });
    await click("dismiss");
  }
  await p.selectOption("#service", "");
  await p.evaluate(() => {
    const slider = document.querySelector("input");
    slider.value = 510;
    slider.dispatchEvent(new Event("input"));
  });
  await click("center");
  await p.waitForTimeout(600);
  for (const [i, label] of ["Auto", "Colectivo", "Subte", "Peatón"].entries()) {
    await p.evaluate((i) => document.querySelectorAll(".pick")[i].click(), i);
    const title = await p.innerText("#identity");
    console.log(title, await p.innerText("#load"));
    assert(
      title.startsWith(label) ||
        (i === 3 && /Subiendo|Bajando|Pasajero de colectivo/.test(title)),
    );
    await p.waitForSelector("#marker", { state: "visible" });
    const [x, y] = await p.evaluate(() =>
      ["left", "top"].map((k) =>
        parseFloat(document.querySelector("#marker").style[k]),
      ),
    );
    await click("dismiss");
    await p.mouse.click(x, y);
    assert.equal(await p.isVisible("#trip"), true);
    await click("dismiss");
  }
  await p.evaluate(() => document.querySelectorAll(".pick")[1].click());
  await click("replay");
  await p.waitForTimeout(500);
  await click("play");
  await p.screenshot({ path: "/tmp/follow.jpg" });
  assert.equal(await p.innerText("#follow"), "Dejar de seguir");
  await click("speed");
  await click("speed");
  await click("speed");
  await click("play");
  await p.waitForFunction(
    () => document.querySelector("#event").textContent === "Viaje finalizado",
    null,
    { timeout: 90000 },
  );
  assert.equal(await p.innerText("#amount"), "100%");
  assert.equal(await p.innerText("#load"), "0 / 80 pasajeros");
  await click("dismiss");
  for (const [i, arrival] of [
    [0, "Estacionado en el garaje"],
    [3, "Dentro del edificio"],
    [5, "Dentro del edificio"],
  ]) {
    await click("center");
    await p.waitForTimeout(500);
    await p.evaluate((i) => document.querySelectorAll(".pick")[i].click(), i);
    if (i === 5)
      assert.match(await p.innerText("#identity"), /^Pasajero de subte/);
    await click("replay");
    await p.waitForFunction(
      (expected) => document.querySelector("#event").textContent === expected,
      arrival,
      { timeout: 50000 },
    );
    assert.equal(await p.isVisible("#marker"), false);
    await p.screenshot({ path: "/tmp/arrival" + i + ".jpg" });
    await click("dismiss");
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
