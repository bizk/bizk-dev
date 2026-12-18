import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 0.65,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.goto(process.env.APP_URL || "http://localhost:5173");
  await page.waitForSelector("nav .active", { timeout: 30000 });
  assert.equal(await page.locator("nav button").count(), 7);
  assert.equal(await page.textContent("#triangles"), "44.000 triángulos");
  await page.screenshot({ path: "/tmp/tunnel.png" });
  await page.click("#pause");
  assert.equal(await page.getAttribute("#pause", "aria-label"), "Reanudar");
  const rect = await page.locator("#view canvas").boundingBox();
  const frame = () => page.screenshot({ clip: rect });
  const frozen = await frame();
  assert.ok((await frame()).equals(frozen));
  await page.uncheck("#heat");
  assert.equal(await page.isVisible("#scale"), false);
  assert.ok(!(await frame()).equals(frozen));
  await page.check("#heat");
  await page.uncheck("#mesh");
  assert.ok(!(await frame()).equals(frozen));
  await page.check("#mesh");
  await page.locator("#speed").press("Home");
  await page.waitForFunction(
    () => parseFloat(document.querySelector("#pressure").textContent) === 0,
  );
  await page.locator("#gust").press("Home");
  await page.locator("#speed").press("End");
  await page.waitForFunction(
    () => document.querySelector("#pressure").textContent === "1531 Pa",
  );
  await page.fill("#angle", "0");
  await page.fill("#elevation", "-30");
  await page.press("#elevation", "Enter");
  assert.equal(await page.inputValue("#elevation"), "-30");
  assert.equal(await page.inputValue("#angle"), "0");
  assert.ok(!(await frame()).equals(frozen));
  const box = await page.locator("#dial").boundingBox();
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 35);
  await page.mouse.up();
  assert.equal(await page.inputValue("#angle"), "312");
  assert.equal(await page.inputValue("#elevation"), "-55");
  await page.click("#fluid");
  assert.equal(await page.isVisible("#lines"), false);
  assert.ok(await page.isVisible("#windKey"));
  await page.click("#pause");
  await page.waitForTimeout(850);
  await page.screenshot({ path: "/tmp/fluid.png" });
  const before = await frame();
  await page.waitForTimeout(350);
  assert.ok(!(await frame()).equals(before));
  await page.evaluate(() => {
    for (const id of ["pause", "steady", "grid", "lines", "dots"])
      document.getElementById(id).click();
  });
  await page.click("#reset");
  assert.equal(await page.inputValue("#speed"), "60");
  assert.equal(await page.inputValue("#angle"), "235");
  assert.equal(await page.getAttribute("#pause", "aria-label"), "Pausar");
  await page.click("#pause");
  const toggle = (...ids) =>
    page.evaluate((ids) => {
      for (const id of ids) document.getElementById(id).click();
    }, ids);
  for (const name of [
    "Ruca",
    "VW Amarok",
    "Mate",
    "Pombero",
    "Batata y queso",
    "Carpincho",
  ]) {
    await page
      .locator("nav")
      .getByText(name, { exact: true })
      .dispatchEvent("click");
    assert.equal(await page.textContent("nav .active"), name);
    if (["VW Amarok", "Ruca"].includes(name)) {
      await toggle("heat", "mesh", "fluid", "pause");
      await page.waitForTimeout(400);
      await toggle("pause", "steady", "lines", "dots");
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      await page.screenshot({ path: "/tmp/" + name + ".png" });
      await toggle("lines", "dots", "mesh", "heat");
    }
    if (name === "Pombero") {
      await toggle("heat", "mesh");
      await page.locator("#view canvas").screenshot({ path: "/tmp/pom.png" });
      await toggle("mesh", "heat");
    }
  }
  // Minimal GLB with one triangle and a binary position buffer.
  const json = JSON.stringify({
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36 }],
  });
  const chunk = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4));
  const words = (...data) => Buffer.from(new Uint32Array(data).buffer);
  const glb = Buffer.concat([
    words(0x46546c67, 2, 64 + chunk.length, chunk.length, 0x4e4f534a),
    chunk,
    words(36, 0x004e4942),
    Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer),
  ]);
  for (const [name, data] of [
    ["test.glb", glb],
    ["test.obj", "v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n"],
    [
      "test.stl",
      "solid test\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid test\n",
    ],
  ]) {
    await page.setInputFiles("#file", {
      name,
      mimeType: "application/octet-stream",
      buffer: Buffer.from(data),
    });
    await page.waitForFunction(
      (n) => document.querySelector("#upload").title === n,
      name,
      { timeout: 5000 },
    );
  }
  await page.setInputFiles("#file", {
    name: "bad.obj",
    mimeType: "text/plain",
    buffer: Buffer.alloc(0),
  });
  await page.waitForSelector("#message", { timeout: 3000 });
  await page.getByText("Carpincho", { exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: "/tmp/mobile.png" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
