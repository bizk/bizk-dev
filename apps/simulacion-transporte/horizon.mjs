import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto("http://localhost:5173");
  const click = (id) =>
    p.evaluate((id) => document.querySelector("#" + id).click(), id);
  const capture = async (name) => {
    await p.waitForTimeout(320);
    await p.screenshot({
      path: "/tmp/" + (process.env.TAG || "new") + name + ".jpg",
    });
  };
  await click("play");
  await click("center");
  await click("collapse");
  await p.evaluate(() => {
    for (let i = 0; i < 8; i++) document.querySelector("#plus").click();
  });
  await capture("close");
  await p.mouse.move(690, 500);
  await p.mouse.down();
  await p.mouse.move(730, 300, { steps: 3 });
  await p.mouse.up();
  await capture("low");
  await p.mouse.move(690, 500);
  await p.mouse.down();
  await p.mouse.move(560, 500, { steps: 2 });
  await p.mouse.up();
  await capture("side");
  await click("collapse");
  await p.selectOption("#district", "Palermo");
  await capture("park");
  await p.mouse.move(776, 380);
  await p.mouse.wheel(0, -3300);
  await p.waitForTimeout(250);
  await capture("trees");
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
