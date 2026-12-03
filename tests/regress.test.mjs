import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp, fixture, cvShow, pressConfirm } from "./helpers.mjs";

async function converted(page) {
  await page.setInputFiles("#file-open", fixture("house.mcstructure"));
  await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
  await page.click("#stepbar [data-step=convert]");
  await page.waitForFunction(() => !document.querySelector("#pv-tag").hidden, null, { timeout: 10000 });
  await pressConfirm(page);
  await page.waitForFunction(() => window.__pk.S.parts.length > 0, null, { timeout: 10000 });
}

test("build step still works", async () => {
  const { page, errors, close } = await openApp();
  try {
    await converted(page);
    await page.click("#stepbar [data-step=build]");
    await page.click("#bb-next"); await page.click("#bb-next");
    assert.equal(await page.$eval("#buildctl", (e) => !e.hidden), true);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test("parts list renders", async () => {
  const { page, close } = await openApp();
  try {
    await converted(page);
    await page.click("#stepbar [data-step=parts]");
    await page.waitForFunction(() => document.querySelectorAll("#plist tr").length > 0, null, { timeout: 10000 });
  } finally { await close(); }
});

test("no old step names", async () => {
  const { page, close } = await openApp();
  try {
    const html = await page.evaluate(() => document.body.innerHTML);
    for (const old of ["部品をそろえる", "変換しなおす"]) assert.ok(!html.includes(old), old);
  } finally { await close(); }
});

test("ipad accept", async () => {
  const { page, close } = await openApp({ device: "iPad (gen 7)" });
  try {
    assert.equal(await page.$eval("#file-open", (e) => e.getAttribute("accept")), null);
  } finally { await close(); }
});
