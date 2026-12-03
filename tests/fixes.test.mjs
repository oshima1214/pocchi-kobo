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

test("open step offers three equal choices", async () => {
  const { page, close } = await openApp();
  try {
    await page.click("#stepbar [data-step=open]");
    const heads = await page.$$eval("#step-open .choice h3", (hs) => hs.map((h) => h.textContent.trim()));
    assert.equal(heads.length, 3);
    assert.match(heads[0], /3D モデルをひらく/);
    assert.match(heads[1], /サンプルで試す/);
    assert.match(heads[2], /自由に作る/);
    assert.equal(await page.$$eval("#step-open .btn.primary", (b) => b.length), 0, "no single red button stands out");
    const sizes = await page.$$eval("#step-open .choice h3", (hs) => hs.map((h) => getComputedStyle(h).fontSize));
    assert.ok(sizes.every((x) => parseFloat(x) >= 16), `headings ${sizes}`);
  } finally { await close(); }
});

test("next button is not red until a model is opened", async () => {
  const { page, close } = await openApp();
  try {
    await page.click("#stepbar [data-step=open]");
    const bg = (sel) => page.$eval(sel, (e) => getComputedStyle(e).backgroundColor);
    assert.equal(await page.$eval("#step-next", (b) => b.disabled), true);
    assert.notEqual(await bg("#step-next"), "rgb(215, 20, 26)");
  } finally { await close(); }
});

// house.mcstructure を開いて ②変換 へ (設定のページが作業台の上に出る)
async function openWizard(page) {
  await page.setInputFiles("#file-open", fixture("house.mcstructure"));
  await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
  await page.click("#stepbar [data-step=convert]");
  await page.waitForFunction(() => !document.querySelector("#pv-tag").hidden && document.querySelector("#pv-busy").hidden, null, { timeout: 15000 });
}
const page = (p) => p.evaluate(() => [...document.querySelectorAll("#cvw .cvw-page")].filter((e) => !e.hidden).map((e) => e.dataset.page).join(","));

test("convert settings are three pages over the stage", async () => {
  const { page: pg, close } = await openApp();
  try {
    await openWizard(pg);
    assert.equal(await shown(pg, "#cvw"), true);
    assert.ok(await pg.$eval("#cvw", (e) => !!e.closest("#split")), "wizard sits on the stage");
    const tabs = await pg.$$eval("#cvw-tabs [data-page]", (b) => b.map((x) => x.textContent.replace(/^\s*\d\s*/, "").trim()));
    assert.deepEqual(tabs, ["大きさ", "変換のしかた", "使うパーツ"]);
    assert.equal(await page(pg), "size");
    assert.equal(await pg.evaluate(() => !!document.getElementById("cv-form").closest("aside")), false, "settings are not in the side panel");
  } finally { await close(); }
});

test("next and back move through pages, confirm only on the last", async () => {
  const { page: pg, close } = await openApp();
  try {
    await openWizard(pg);
    assert.equal(await shown(pg, "#cvw-confirm"), false);
    await pg.click("#cvw-next");
    assert.equal(await page(pg), "how");
    assert.equal(await shown(pg, "#cvw-confirm"), false);
    await pg.click("#cvw-next");
    assert.equal(await page(pg), "parts");
    assert.equal(await shown(pg, "#cvw-confirm"), true);
    assert.equal(await shown(pg, "#cvw-next"), false);
    await pg.click("#cvw-back");
    assert.equal(await page(pg), "how");
    await pg.click("#cvw-tabs [data-page=size]");
    assert.equal(await page(pg), "size");
  } finally { await close(); }
});

test("after confirm only the models show, with a redo button at the bottom center", async () => {
  const { page: pg, close } = await openApp();
  try {
    await openWizard(pg);
    await pg.click("#cvw-tabs [data-page=parts]");
    await pg.click("#cvw-confirm");
    await pg.waitForFunction(() => window.__pk.S.parts.length > 0 && document.querySelector("#pv-tag").hidden, null, { timeout: 15000 });
    assert.equal(await shown(pg, "#cvw"), false);
    assert.equal(await shown(pg, "#cv-redo"), true);
    const sp = await pg.$eval("#split", (e) => e.getBoundingClientRect());
    const b = await pg.$eval("#cv-redo", (e) => e.getBoundingClientRect());
    assert.ok(Math.abs((b.left + b.right) / 2 - (sp.left + sp.right) / 2) < 4, "centered");
    assert.ok(b.top > sp.top + sp.height * 0.7, "near the bottom");
    await pg.click("#cv-redo");
    assert.equal(await shown(pg, "#cvw"), true);
    assert.equal(await page(pg), "size");
  } finally { await close(); }
});

test("counts show on every settings page, and only there", async () => {
  const { page: pg, close } = await openApp();
  try {
    await openWizard(pg);
    const stats = () => pg.$eval("#cv-stats", (e) => e.textContent);
    assert.equal(await shown(pg, "#cv-stats"), true);
    assert.match(await stats(), /\d+ パーツ.*\d+ 色.*\d+ 段/);
    await pg.click("#cvw-next");
    assert.equal(await shown(pg, "#cv-stats"), true);
    await pg.click("#cvw-tabs [data-page=parts]");
    await pg.click("#cvw-confirm");
    await pg.waitForFunction(() => window.__pk.S.parts.length > 0 && document.querySelector("#pv-tag").hidden, null, { timeout: 15000 });
    assert.equal(await shown(pg, "#cv-stats"), false, "not after the settings close");
    await pg.click("#stepbar [data-step=open]");
    assert.equal(await shown(pg, "#cv-stats"), false, "not in ひらく");
    await pg.click("#stepbar [data-step=edit]");
    assert.match(await pg.$eval("footer.status", (e) => e.textContent), /\d+ パーツ[\s\S]*\d+ 色[\s\S]*\d+ 段/);
  } finally { await close(); }
});

test("preview shows a yellow dashed frame, confirmed model a normal frame", async () => {
  const { page: pg, close } = await openApp();
  try {
    await openWizard(pg);
    const frame = () => pg.$eval("#pane-out", (e) => { const c = getComputedStyle(e); return { style: c.borderTopStyle, color: c.borderTopColor, w: parseFloat(c.borderTopWidth) }; });
    const f1 = await frame();
    assert.equal(f1.style, "dashed");
    assert.equal(f1.color, "rgb(255, 207, 0)");
    assert.ok(f1.w >= 3, `width ${f1.w}`);
    assert.equal(await pg.evaluate(() => window.__pocchi.previewOpacity()), 1, "preview drawn in normal colors");
    await pg.click("#cvw-tabs [data-page=parts]");
    await pg.click("#cvw-confirm");
    await pg.waitForFunction(() => window.__pk.S.parts.length > 0 && document.querySelector("#pv-tag").hidden, null, { timeout: 15000 });
    assert.notEqual((await frame()).style, "dashed");
  } finally { await close(); }
});

test("counts sit in the settings footer, and are gone after confirm", async () => {
  const { page: pg, close } = await openApp();
  try {
    await openWizard(pg);
    assert.equal(await pg.$eval("#cv-stats", (e) => !!e.closest("#cvw .cvw-foot")), true, "in the footer while choosing");
    const foot = await pg.$eval("#cvw .cvw-foot", (e) => e.getBoundingClientRect());
    const st = await pg.$eval("#cv-stats", (e) => e.getBoundingClientRect());
    const next = await pg.$eval("#cvw-next", (e) => e.getBoundingClientRect());
    assert.ok(st.top >= foot.top - 1 && st.bottom <= foot.bottom + 1 && st.right <= next.left, "left of the buttons");
    await pg.click("#cvw-tabs [data-page=parts]");
    await pg.click("#cvw-confirm");
    await pg.waitForFunction(() => window.__pk.S.parts.length > 0 && document.querySelector("#pv-tag").hidden, null, { timeout: 15000 });
    assert.equal(await shown(pg, "#cv-stats"), false);
    assert.equal(await shown(pg, "#cv-redo"), true);
  } finally { await close(); }
});

// AR を始めて、四隅を合わせる前 (案内パネルが出ている) まで
async function arCalibrating(page) {
  await page.evaluate(() => window.__pocchi.setStep("build"));
  await page.click("#stepbar [data-step=build]");
  await page.click("#btn-ar");
  await page.waitForFunction(() => document.body.dataset.uiAr === "calibrating", null, { timeout: 10000 });
}

test("auto tracking starts off, even if it was on last time", async () => {
  const { page, close } = await openApp({ camera: true, storage: savedParts(2, { "pocchi-kobo-step": "build", "pocchi-kobo-ar": JSON.stringify({ plate: [32, 32], marks: true, auto: true }) }) });
  try {
    await arCalibrating(page);
    assert.equal(await page.$eval("#ar-auto2", (c) => c.checked), false);
    assert.equal(await page.evaluate(() => window.__pocchi.ar.data.auto), false);
  } finally { await close(); }
});

test("turning auto tracking on does not tuck the guide by itself", async () => {
  const { page, close } = await openApp({ camera: true, storage: savedParts(2, { "pocchi-kobo-step": "build" }) });
  try {
    await arCalibrating(page);
    await page.check("#ar-auto2");
    await page.waitForTimeout(400);
    assert.equal(await shown(page, "#ar-guide"), true);
    assert.equal(await shown(page, "#arbar-tab"), false);
  } finally { await close(); }
});

test("the guide tucks to the right with its − button and comes back", async () => {
  const { page, close } = await openApp({ camera: true, storage: savedParts(2, { "pocchi-kobo-step": "build" }) });
  try {
    await arCalibrating(page);
    await page.click("#ar-guide-hide");
    await page.waitForTimeout(400);
    const vw = await page.evaluate(() => innerWidth);
    const left = await page.$eval("#ar-guide", (e) => e.getBoundingClientRect().left);
    assert.ok(left >= vw - 1 || !(await shown(page, "#ar-guide")), `guide still on screen (left ${left})`);
    assert.equal(await shown(page, "#arbar-tab"), true);
    await page.click("#arbar-tab");
    await page.waitForTimeout(400);
    assert.ok((await page.$eval("#ar-guide", (e) => e.getBoundingClientRect().left)) < vw - 50);
    assert.equal(await shown(page, "#arbar-tab"), false);
  } finally { await close(); }
});

for (const [w, h, tag] of [[1300, 860, "desktop"], [375, 812, "phone"]]) {
  test(`settings never cover the models (${tag})`, async () => {
    const { page: pg, close } = await openApp({ viewport: { width: w, height: h } });
    try {
      await openWizard(pg);
      const r = (sel) => pg.$eval(sel, (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, h: b.height }; });
      const wz = await r("#cvw");
      for (const pane of ["#pane-src", "#pane-out"]) {
        const p = await r(pane);
        const overlap = !(wz.r <= p.l || wz.l >= p.r || wz.b <= p.t || wz.t >= p.b);
        assert.equal(overlap, false, `${pane} overlaps the settings`);
        assert.ok(p.h >= 100, `${pane} height ${p.h}`);
      }
    } finally { await close(); }
  });
}

test("auto tracking says how many red dots it sees", async () => {
  const { page, close } = await openApp({ camera: true, storage: savedParts(2, { "pocchi-kobo-step": "build" }) });
  try {
    await arCalibrating(page);
    await page.check("#ar-auto2");
    await page.waitForFunction(() => /見つけた赤い点: \d+ \/ 4/.test(document.getElementById("ar-guide-text").textContent), null, { timeout: 5000 });
    assert.match(await page.textContent("#ar-guide-text"), /見つけた赤い点: 0 \/ 4/);
  } finally { await close(); }
});
