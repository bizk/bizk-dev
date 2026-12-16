import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window);
    window.lastHeatMinute = -1;
    const WorkerBase = window.Worker;
    window.Worker = class extends WorkerBase {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", (e) => {
          if (e.data.pixels?.length === 65536)
            window.lastHeatMinute = e.data.minute;
        });
      }
    };
    window.samples = [];
    window.readbacks = 0;
    const read = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      window.readbacks++;
      return read.apply(this, args);
    };
    window.requestAnimationFrame = (fn) =>
      frame((t) => {
        const start = performance.now();
        fn(t);
        if (fn.name !== "")
          window.samples.push({ start, ms: performance.now() - start });
      });
  });
  await p.goto(process.env.APP_URL || "http://localhost:5173");
  await p.evaluate(() => document.querySelector("#play").click());
  for (const heat of [false, true]) {
    const stats = await p.evaluate(async (heat) => {
      if (heat) document.querySelector("#heat").click();
      const raf = () => new Promise(requestAnimationFrame);
      const slider = document.querySelector("input");
      for (let i = 0; i < 35; i++) {
        if (i === 5) {
          window.samples = [];
          window.readbacks = 0;
        }
        slider.value = 510 + i;
        slider.dispatchEvent(new Event("input"));
        await raf();
      }
      const timings = window.samples.map((s) => s.ms).sort((a, b) => a - b);
      const intervals = window.samples
        .slice(1)
        .map((s, i) => s.start - window.samples[i].start)
        .sort((a, b) => a - b);
      const stats = (v) =>
        [
          v[Math.floor(v.length / 2)],
          v[Math.floor(v.length * 0.95)],
          v.at(-1),
        ].map((x) => +x.toFixed(2));
      return {
        heat,
        frames: timings.length,
        readbacks,
        mainThreadMs: stats(timings),
        intervalMs: stats(intervals),
      };
    }, heat);
    console.log(stats);
    assert(stats.frames >= 30);
    assert.equal(stats.readbacks, 0);
    if (heat) await p.waitForFunction(() => window.lastHeatMinute === 544);
    await p.waitForTimeout(350);
    await p.screenshot({
      path: "/tmp/" + (process.env.TAG || "heat-test-") + heat + ".jpg",
    });
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
