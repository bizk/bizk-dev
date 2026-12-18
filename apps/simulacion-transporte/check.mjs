import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { stops, routes } from "./flows.js";
import city from "./caba.json" with { type: "json" };
assert.equal(city.districts.length, 48);
assert.equal(routes.length, 31);
assert.equal(stops.filter((s) => s.mode === 2).length, 90);
for (const bus of [true, false]) {
  const selected = stops.filter((s) => s.mode === (bus ? 1 : 2));
  const total = (key) =>
    selected.flatMap((s) => s[key]).reduce((a, b) => a + b);
  assert.ok(Math.abs(total("ins") - total("outs")) < 0.001);
  assert.ok(Math.abs(total("ins") - (bus ? 883000 : 743447.15)) < 0.001);
}
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(process.env.APP_URL || "http://localhost:5173");
  await page.waitForSelector("canvas");
  await page.evaluate(() => {
    const click = (id) => document.querySelector(id).click();
    click("#play");
    click("#speed");
    click("#collapse");
    click("#lineB");
  });
  await page.screenshot({ path: "/tmp/mobile.jpg" });
  assert.match(await page.innerText("#details"), /17 paradas/);
  assert.equal(await page.innerText("#speed"), "5×");
  assert.equal(await page.innerText("#clock"), "08:30");
  await page.evaluate(() => {
    document.querySelector("#all").click();
    document.querySelector(".row").click();
  });
  assert.equal(await page.getAttribute(".row", "aria-pressed"), "false");
  await page.evaluate(() => {
    document.querySelectorAll(".row")[1].click();
    for (const i of [2, 4, 5]) document.querySelectorAll(".row")[i].click();
  });
  await page.waitForFunction(
    () => document.querySelector("#in").textContent === "0",
  );
  await page.click("#collapse");
  await page.selectOption("#district", "Palermo");
  const location = () =>
    page.evaluate(() => document.querySelector(".district").style.left);
  await page.waitForFunction(
    () => document.querySelector(".district").style.left !== "",
  );
  for (const key of ["w", "a", "s", "d"]) {
    const before = await location();
    await page.keyboard.down(key);
    await page.waitForFunction(
      (x) => document.querySelector(".district").style.left !== x,
      before,
    );
    await page.keyboard.up(key);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
