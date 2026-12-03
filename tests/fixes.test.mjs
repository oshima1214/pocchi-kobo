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
