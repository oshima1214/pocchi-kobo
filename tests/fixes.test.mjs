// 2026-12-03 の修正 (AR パネル・左の欄の開閉・ひらくの選択肢・変換のページ・部品の絵の色)
import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp, savedParts, fixture } from "./helpers.mjs";

const shown = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden" && r.width > 0 && r.height > 0; }).catch(() => false);

test("shelf thumbnails stay light gray whatever the color", async () => {
  const { page, close } = await openApp({ storage: savedParts(1, { "pocchi-kobo-step": "edit" }) });
  try {
    await page.evaluate(() => window.__pocchi.setStep("edit"));
    await page.waitForFunction(() => document.querySelector("#shelf .tile img"), null, { timeout: 10000 });
    await page.waitForTimeout(1500);
    const before = await page.$eval("#shelf .tile img", (i) => i.src);
    await page.evaluate(() => { const b = [...document.querySelectorAll("#swatches .stud")].find((x) => x.title !== document.querySelector("#swatches .stud[aria-pressed=true]")?.title); b.click(); });
    await page.waitForFunction((b) => document.querySelector("#shelf .tile img").src !== b, before, { timeout: 4000 }).catch(() => {});
    const after = await page.$eval("#shelf .tile img", (i) => i.src);
    assert.equal(after, before);
  } finally { await close(); }
});

// AR を「合わせ終わった」ところまで進める (四隅は手で置く。自動で追うは切る)
async function arReady(page) {
  await page.evaluate(() => window.__pocchi.setStep("build"));
  await page.click("#stepbar [data-step=build]");  // 左の欄を開く
  await page.click("#btn-ar");
  await page.waitForFunction(() => document.body.dataset.uiAr === "calibrating", null, { timeout: 10000 });
  await page.evaluate(() => {
    const ar = window.__pocchi.ar;
    ar.data.taps = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]];
    ar.finishCorners();
  });
  await page.waitForFunction(() => !document.getElementById("arbar").hidden, null, { timeout: 5000 });
}
const arStorage = () => savedParts(2, { "pocchi-kobo-step": "build", "pocchi-kobo-ar": JSON.stringify({ plate: [32, 32], marks: true, auto: false }) });

test("AR panel tucks to the right and comes back", async () => {
  const { page, close } = await openApp({ camera: true, storage: arStorage() });
  try {
    await arReady(page);
    assert.equal(await shown(page, "#arbar-tab"), false);
    await page.click("#arbar-hide");
    await page.waitForTimeout(400);
    assert.equal(await shown(page, "#arbar-tab"), true);
    const vw = await page.evaluate(() => innerWidth);
    const left = await page.$eval("#arbar", (e) => e.getBoundingClientRect().left);
    assert.ok(left >= vw - 1 || !(await shown(page, "#arbar")), `arbar still on screen (left ${left})`);
    const tab = await page.$eval("#arbar-tab", (e) => e.getBoundingClientRect());
    assert.ok(tab.right >= vw - 40, "tab sits at the right edge");
    await page.click("#arbar-tab");
    await page.waitForTimeout(400);
    assert.equal(await shown(page, "#arbar-tab"), false);
    assert.ok((await page.$eval("#arbar", (e) => e.getBoundingClientRect().left)) < vw - 50);
  } finally { await close(); }
});

test("AR panel remembers being tucked", async () => {
  const { page, close } = await openApp({ camera: true, storage: arStorage() });
  try {
    await arReady(page);
    await page.click("#arbar-hide");
    await page.waitForTimeout(300);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("pocchi-kobo-ar")));
    assert.equal(saved.tucked, true);
  } finally { await close(); }
});

test("side panel is closed at start and the stage is full width", async () => {
  const { page, close } = await openApp();
  try {
    assert.equal(await shown(page, "aside.side"), false);
    const w = await page.$eval("#stage", (e) => e.getBoundingClientRect().width);
    assert.ok(w > 1250, `stage width ${w}`);
  } finally { await close(); }
});

test("clicking a step opens the side panel, the same step again closes it", async () => {
  const { page, close } = await openApp();
  try {
    await page.click("#stepbar [data-step=open]");
    assert.equal(await shown(page, "aside.side"), true);
    assert.equal(await shown(page, "#step-open"), true);
    await page.click("#stepbar [data-step=open]");
    assert.equal(await shown(page, "aside.side"), false);
  } finally { await close(); }
});

test("clicking another step keeps the side panel open", async () => {
  const { page, close } = await openApp();
  try {
    await page.click("#stepbar [data-step=open]");
    await page.click("#stepbar [data-step=edit]");
    assert.equal(await shown(page, "aside.side"), true);
    assert.equal(await shown(page, "#step-edit"), true);
    assert.equal(await page.evaluate(() => window.__pk.step), "edit");
  } finally { await close(); }
});

test("phone: side panel closed at start, opens from the bottom menu", async () => {
  const { page, close } = await openApp({ viewport: { width: 375, height: 812 } });
  try {
    assert.equal(await shown(page, "aside.side"), false);
    const h = await page.$eval("#stage", (e) => e.getBoundingClientRect().height);
    assert.ok(h > 500, `stage height ${h}`);
    await page.click("#stepbar [data-step=open]");
    assert.equal(await shown(page, "aside.side"), true);
  } finally { await close(); }
});
