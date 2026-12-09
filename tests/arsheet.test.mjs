// アプリ名・赤い四隅の確定・シートだけの表示 (2026-12-09)
import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp, savedParts } from "./helpers.mjs";

const shown = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== "none" && !e.hidden && r.width > 0 && r.height > 0; }).catch(() => false);
const arStore = () => savedParts(2, { "pocchi-kobo-step": "build", "pocchi-kobo-ar": JSON.stringify({ plate: [32, 32], marks: true }) });
async function calibrating(page) {
  await page.evaluate(() => window.__pocchi.setStep("build"));
  await page.click("#stepbar [data-step=build]");
  await page.click("#btn-ar");
  await page.waitForFunction(() => document.body.dataset.uiAr === "calibrating", null, { timeout: 10000 });
}
// 映像の中の赤い点の代わり (0〜1 の位置と大きさ)
const RED = [[0.3, 0.3, 12], [0.7, 0.3, 12], [0.7, 0.7, 12], [0.3, 0.7, 12]];

test("the app is called ブリックス・ナビ", async () => {
  const { page, close } = await openApp();
  try {
    assert.equal(await page.title(), "ブリックス・ナビ");
    assert.equal((await page.textContent(".brand-name")).trim(), "ブリックス・ナビ");
    assert.ok(!(await page.evaluate(() => document.body.innerHTML)).includes("レゴブロック"));
  } finally { await close(); }
});

test("found corners wait for 確定, then auto tracking turns off", async () => {
  const { page, close } = await openApp({ camera: true, storage: arStore() });
  try {
    await calibrating(page);
    await page.evaluate((pts) => window.__pocchi.ar.fakeRed(pts), RED);
    await page.check("#ar-auto2");
    await page.waitForFunction(() => !document.getElementById("ar-auto-ok").disabled, null, { timeout: 5000 });
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.body.dataset.uiAr), "calibrating", "does not lock on by itself");
    assert.match(await page.textContent("#ar-guide-text"), /4 つ見つけました/);
    await page.click("#ar-auto-ok");
    await page.waitForFunction(() => document.body.dataset.uiAr === "ready", null, { timeout: 5000 });
    assert.equal(await page.$eval("#ar-auto", (c) => c.checked), false);
    const taps = await page.evaluate(() => JSON.stringify(window.__pocchi.ar.data.taps));
    await page.evaluate(() => window.__pocchi.ar.fakeRed([[0.2, 0.2, 12], [0.8, 0.25, 12], [0.75, 0.8, 12], [0.25, 0.75, 12]]));
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => JSON.stringify(window.__pocchi.ar.data.taps)), taps, "no tracking after 確定");
    assert.equal(await shown(page, "#ar-redo"), true, "合わせ直す is still there");
  } finally { await close(); }
});

test("sheet-only view with free viewpoint, flips, and back to camera", async () => {
  const { page, close } = await openApp({ camera: true, storage: arStore() });
  try {
    await calibrating(page);
    await page.evaluate(() => { const ar = window.__pocchi.ar; ar.data.taps = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]]; ar.finishCorners(); });
    await page.waitForFunction(() => !document.getElementById("arbar").hidden, null, { timeout: 5000 });
    assert.equal(await shown(page, "#ar-mirror-x"), false);
    await page.click("#ar-sheet");
    assert.equal(await page.evaluate(() => document.body.dataset.uiArview), "sheet");
    assert.equal(await shown(page, "#ar-video"), false, "camera picture is hidden");
    assert.equal(await page.evaluate(() => window.__pocchi.ar.sheetVisible()), true, "the sheet is drawn in 3D");
    assert.equal(await page.evaluate(() => window.__pocchi.controlsEnabled()), true, "viewpoint can move");
    await page.click("#ar-mirror-x");
    assert.equal(await page.$eval("#view", (c) => c.style.scale), "-1 1");
    await page.click("#ar-mirror-y");
    assert.ok(["-1 -1", "-1"].includes(await page.$eval("#view", (c) => c.style.scale)), "both flipped");  // ブラウザは "-1 -1" を "-1" と書く
    await page.click("#ar-sheet");
    assert.equal(await page.evaluate(() => document.body.dataset.uiArview), "camera");
    assert.equal(await shown(page, "#ar-video"), true);
    assert.equal(await page.$eval("#view", (c) => c.style.scale), "");
  } finally { await close(); }
});
