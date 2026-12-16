import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.metrics = { calls: 0, triangles: 0, lines: 0 };
    for (const name of [
      "drawElements",
      "drawArrays",
      "drawElementsInstanced",
      "drawArraysInstanced",
    ]) {
      const gl = WebGL2RenderingContext.prototype,
        orig = gl[name];
      gl[name] = function (...args) {
        const n =
          args[name.includes("Elements") ? 1 : 2] *
          (name.includes("Instanced") ? args.at(-1) : 1);
        metrics.calls++;
        if (args[0] === this.TRIANGLES) metrics.triangles += n / 3;
        if (args[0] === this.LINES) metrics.lines += n / 2;
        if (args[0] === this.LINE_STRIP) metrics.lines += n - 1;
        return orig.apply(this, args);
      };
    }
  });
  await page.goto(process.env.APP_URL || "http://localhost:5173");
  await page.waitForSelector("canvas");
  const results = await page.evaluate(async () => {
    const click = (id) => document.getElementById(id).click();
    const wait = async () => {
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    };
    click("play");
    await wait();
    const data = [];
    for (const steps of [0, 3, 4]) {
      window.metrics = { calls: 0, triangles: 0, lines: 0 };
      if (!steps) click("center");
      for (let i = 0; i < steps; i++) click("plus");
      await wait();
      data.push(window.metrics);
    }
    return data;
  });
  console.log(results);
  assert.deepEqual(errors, []);
  assert(
    results[2].triangles > 0 && results[2].triangles < results[0].triangles,
  );
  await page.screenshot({
    path: process.env.APP_URL ? "/tmp/before-cam.jpg" : "/tmp/after-cam.jpg",
  });
  await page.mouse.move(800, 380);
  await page.mouse.down();
  await page.mouse.move(980, 420, { steps: 5 });
  await page.mouse.up();
  const reset = await page.evaluate(async () => {
    const wait = async () => {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
    };
    await wait();
    document.querySelector("#home").click();
    await wait();
    window.metrics = { calls: 0, triangles: 0, lines: 0 };
    document.querySelector("#center").click();
    await wait();
    return window.metrics;
  });
  console.log("Regreso al centro", reset);
  assert.equal(reset.lines, results[0].lines);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
