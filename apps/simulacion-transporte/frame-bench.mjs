import { chromium } from "playwright-core";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  page.on("pageerror", console.error);
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.stats = [];
    let calls = 0;
    for (const name of [
      "drawElements",
      "drawArrays",
      "drawElementsInstanced",
      "drawArraysInstanced",
    ]) {
      const gl = WebGL2RenderingContext.prototype,
        orig = gl[name];
      gl[name] = function (...args) {
        calls++;
        return orig.apply(this, args);
      };
    }
    window.requestAnimationFrame = (fn) =>
      raf((t) => {
        if (fn.name !== "frame") return fn(t);
        const start = performance.now();
        calls = 0;
        fn(t);
        stats.push({ start, ms: performance.now() - start, calls });
      });
  });
  await page.goto(process.env.APP_URL || "http://localhost:5173");
  await page.waitForSelector("canvas");
  for (const view of ["CABA", "Centro", "WASD", "Calor"]) {
    if (view === "Centro")
      await page.evaluate(() => document.querySelector("#center").click());
    if (view === "WASD") await page.keyboard.down("w");
    if (view === "Calor") {
      await page.keyboard.up("w");
      await page.evaluate(() => {
        document.querySelector("#center").click();
        document.querySelector("#heat").click();
      });
    }
    console.log(
      view,
      await page.evaluate(async () => {
        window.stats = [];
        while (stats.length < 40) await new Promise(requestAnimationFrame);
        const data = stats.slice(6);
        const summary = (values) => {
          values.sort((a, b) => a - b);
          return [0.5, 0.95].map((q) =>
            Number(values[Math.floor(values.length * q)].toFixed(2)),
          );
        };
        return {
          intervalo: summary(
            data.slice(1).map((s, i) => s.start - data[i].start),
          ),
          cpu: summary(data.map((s) => s.ms)),
          dibujos: summary(data.map((s) => s.calls)),
        };
      }),
    );
  }
} finally {
  await browser.close();
}
