import { test } from "node:test";
import assert from "node:assert/strict";
import { Mesh, SphereGeometry, Vector3, Scene } from "three";
import { createFlow } from "./flow.js";
import { solver } from "./fluid.js";

test("A solid sphere slows the wake and the field responds to wind reversal", () => {
  const grid = solver(new Mesh(new SphereGeometry(1, 24, 12)));
  const wind = new Vector3(1, 0, 0);
  const x = (x, y = 0) =>
    grid.velocity(new Vector3(x, y, 0), wind, new Vector3()).x;
  grid.initialize(wind);
  assert.equal(x(1.08), 0);
  const initial = x(1.8);
  for (let i = 0; i < 36; i++) grid.advance(wind, 0.4);
  assert.ok(x(1.8) < initial * 0.5);
  assert.ok(x(0, 2) > 0.8);
  wind.negate();
  for (let i = 0; i < 70; i++) grid.advance(wind, 0.4);
  assert.ok(x(0, 2) < 0);
});

test("Both modes use continuous lines and a common velocity deviation scale", () => {
  const object = new Mesh(new SphereGeometry(1, 24, 12));
  const flow = createFlow(new Scene());
  flow.setModel(object);
  const geometry = flow.stream.geometry;
  const deviations = geometry.attributes.deviation.array;
  const check = () => {
    assert.equal(deviations[0], 0);
    assert.ok(deviations.some((d) => d > 0.45));
    assert.ok(deviations.every(Number.isFinite));
    for (let i = 0; i < geometry.index.count; i += 2) {
      assert.equal(geometry.index.getX(i) + 1, geometry.index.getX(i + 1));
    }
  };
  flow.trace(235, 0, false);
  check();
  const dir = flow.trace(235, 0, true);
  const grid = solver(object);
  grid.initialize(dir);
  grid.advance(dir, 0.4);
  flow.integrate(grid.velocity);
  check();
});
