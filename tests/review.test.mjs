// 最後の見直しで見つかったこと
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { openApp, savedParts, fixture, cvShow, pressConfirm } from "./helpers.mjs";

const nParts = (page) => page.evaluate(() => window.__pk.S.parts.length);
async function answerYesIfAsked(page) {
  if (await page.$("#dlg-confirm[open]")) await page.click("#dlg-confirm [data-answer=yes]");
}
async function openSampleKey(page, key) {
  const p = page.evaluate((k) => window.__pocchi.openSample(k), key);
  await page.waitForTimeout(300);
  await answerYesIfAsked(page);
  await p;
  await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
}
async function toConvertAndWait(page) {
  await page.click("#stepbar [data-step=convert]");
  await page.waitForFunction(() => !document.querySelector("#pv-tag").hidden && document.querySelector("#pv-busy").hidden, null, { timeout: 15000 });
}
async function confirmNow(page) {
  await pressConfirm(page);
  await page.waitForFunction(() => window.__pk.S.parts.length > 0 && document.querySelector("#pv-tag").hidden, null, { timeout: 15000 });
}

test("toasts visible in split steps", async () => {
  const { page, close } = await openApp();
  try {
    await page.setInputFiles("#file-open", fixture("house.mcstructure"));
    await page.waitForSelector(".toast", { timeout: 5000 });
    assert.notEqual(await page.$eval("#toasts", (e) => getComputedStyle(e).display), "none");
    assert.ok(await page.$eval(".toast", (e) => e.getBoundingClientRect().height > 0));
  } finally { await close(); }
});

test("cached preview not reused for another model", async () => {
  const { page, close } = await openApp();
  try {
    await openSampleKey(page, "duck");
    await toConvertAndWait(page);
    await confirmNow(page);
    await page.click("#btn-save");
    await page.waitForSelector("#dlg-export[open]");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#ex-form button[value=ok]")]);
    const file = (await dl.path()) + ".pocchi";
    fs.copyFileSync(await dl.path(), file);
    await page.click("#stepbar [data-step=open]");
    await openSampleKey(page, "mushroom");
    await toConvertAndWait(page);
    await cvShow(page, "#cv-sym");
    await page.uncheck("#cv-sym");
    await page.check("#cv-hollow");
    await page.waitForFunction(() => document.querySelector("#pv-busy").hidden, null, { timeout: 15000 });
    await page.waitForTimeout(500);
    await page.setInputFiles("#file-open", file);
    await page.waitForTimeout(300);
    await answerYesIfAsked(page);
    await page.waitForFunction(() => window.__pk.step === "edit" && !document.querySelector("#stepbar [data-step=convert]").disabled, null, { timeout: 15000 });
    await page.click("#stepbar [data-step=convert]");
    await page.waitForTimeout(500);
    await cvShow(page, "#cv-sym");
    await page.uncheck("#cv-sym");
    await page.check("#cv-hollow");
    await page.waitForFunction(() => !document.querySelector("#pv-tag").hidden && document.querySelector("#pv-busy").hidden, null, { timeout: 15000 });
    await pressConfirm(page);
    await page.waitForFunction(() => document.querySelector("#pv-tag").hidden, null, { timeout: 15000 });
    const expected = await page.evaluate(() => window.__pocchi.convertModel(window.__pk.CV.model.root, window.__pk.CV.model.ext, window.__pocchi.convertOptions()).parts.length);
    assert.equal(await nParts(page), expected);
  } finally { await close(); }
});

test("open step shows confirmed model, not a stale ghost", async () => {
  const { page, close } = await openApp();
  try {
    await page.setInputFiles("#file-open", fixture("house.mcstructure"));
    await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
    await toConvertAndWait(page);
    await confirmNow(page);
    await cvShow(page, "#cv-mc-scale");
    await page.selectOption("#cv-mc-scale", "BLOCK");
    await page.waitForFunction(() => !document.querySelector("#pv-tag").hidden, null, { timeout: 10000 });
    await page.click("#stepbar [data-step=open]");
    await page.waitForTimeout(300);
    assert.equal(await page.$eval("#pv-tag", (e) => e.hidden), true);
    assert.equal(await page.$eval("#pane-out .pane-empty", (e) => e.hidden), true);
  } finally { await close(); }
});

test("open step shows existing parts on the right", async () => {
  const { page, close } = await openApp({ storage: savedParts(2, { "pocchi-kobo-step": "edit" }) });
  try {
    await page.click("#stepbar [data-step=open]");
    await page.waitForTimeout(300);
    assert.equal(await page.$eval("#pane-out .pane-empty", (e) => e.hidden), true);
  } finally { await close(); }
});

test("confirm keeps hand-placed parts when converted parts were deleted", async () => {
  const { page, close } = await openApp();
  try {
    await page.setInputFiles("#file-open", fixture("house.mcstructure"));
    await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
    await toConvertAndWait(page);
    await confirmNow(page);
    await page.click("#stepbar [data-step=edit]");
    await page.evaluate(() => {
      const S = window.__pk.S;
      S.sel = new Set(S.parts.map((p) => p.id)); window.__pocchi.deleteSelected();
      S.active = null; window.__pocchi.addPart();
    });
    assert.equal(await nParts(page), 1);
    await page.click("#stepbar [data-step=convert]");
    await page.waitForTimeout(800);
    await pressConfirm(page);
    await page.waitForTimeout(300);
    await answerYesIfAsked(page);
    await page.waitForFunction(() => window.__pk.S.parts.length > 1, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__pk.S.parts.filter((p) => !p.group).length), 1);
  } finally { await close(); }
});
