import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp } from "./helpers.mjs";

const visible = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return !!(e.offsetParent || getComputedStyle(e).position === "fixed") && r.width > 0 && r.height > 0; }).catch(() => false);
const box = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; });

test("split visible only in open and convert", async () => {
  const { page, close } = await openApp();
  try {
    assert.equal(await visible(page, "#split"), true);
    assert.equal(await visible(page, "#view"), false);
    await page.click("#stepbar [data-step=edit]");
    assert.equal(await visible(page, "#split"), false);
    assert.equal(await visible(page, "#view"), true);
  } finally { await close(); }
});

test("empty placeholders", async () => {
  const { page, close } = await openApp();
  try {
    assert.equal(await visible(page, "#pane-src .pane-empty"), true);
    assert.equal(await visible(page, "#pane-out .pane-empty"), true);
    assert.equal((await page.textContent("#pane-src .pane-empty")).trim(), "ここに元の 3D モデルが出ます");
    assert.equal((await page.textContent("#pane-out .pane-empty")).trim(), "変換するとレゴのモデルが出ます");
    assert.equal(await visible(page, "#pv-tag"), false);
  } finally { await close(); }
});

test("split side by side on desktop", async () => {
  const { page, close } = await openApp({ viewport: { width: 1300, height: 860 } });
  try {
    const a = await box(page, "#pane-src"), b = await box(page, "#pane-out");
    assert.ok(a.r <= b.l + 1, `${a.r} <= ${b.l}`);
  } finally { await close(); }
});

test("split stacks on phone", async () => {
  const { page, close } = await openApp({ viewport: { width: 375, height: 812 } });
  try {
    const a = await box(page, "#pane-src"), b = await box(page, "#pane-out");
    assert.ok(a.b <= b.t + 1, `${a.b} <= ${b.t}`);
    assert.ok(a.h >= 120 && b.h >= 120, `${a.h}, ${b.h}`);
  } finally { await close(); }
});
