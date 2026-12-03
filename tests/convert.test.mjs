import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp, fixture, cvShow, pressConfirm } from "./helpers.mjs";

const nParts = (page) => page.evaluate(() => window.__pk.S.parts.length);
const tagShown = (page) => page.$eval("#pv-tag", (e) => !e.hidden);
const step = (page) => page.evaluate(() => window.__pk.step);

// house.mcstructure を開いて ②変換 へ。プレビューができるまで待つ
async function toConvert(page) {
  await page.setInputFiles("#file-open", fixture("house.mcstructure"));
  await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
  await page.click("#stepbar [data-step=convert]");
  await page.waitForFunction(() => !document.querySelector("#pv-tag").hidden, null, { timeout: 10000 });
}
async function confirm(page) {
  await pressConfirm(page);
  await page.waitForFunction(() => window.__pk.S.parts.length > 0 && document.querySelector("#pv-tag").hidden, null, { timeout: 10000 });
}
async function changeScale(page, v) {
  await cvShow(page, "#cv-mc-scale");
  await page.selectOption("#cv-mc-scale", v);
  await page.waitForFunction(() => !document.querySelector("#pv-tag").hidden && document.querySelector("#pv-busy").hidden, null, { timeout: 10000 });
}

test("preview is ghost before confirm", async () => {
  const { page, close } = await openApp();
  try {
    await toConvert(page);
    assert.equal(await tagShown(page), true);
    assert.equal(await nParts(page), 0);
  } finally { await close(); }
});

test("confirm makes it real", async () => {
  const { page, close } = await openApp();
  try {
    await toConvert(page);
    await confirm(page);
    assert.ok((await nParts(page)) > 0);
    assert.equal(await tagShown(page), false);
    assert.equal((await page.textContent("#step-next")).trim(), "次へ：編集 →");
  } finally { await close(); }
});

test("changing option shows ghost again", async () => {
  const { page, close } = await openApp();
  try {
    await toConvert(page);
    await confirm(page);
    const n = await nParts(page);
    await changeScale(page, "BLOCK");
    assert.equal(await tagShown(page), true);
    assert.equal(await nParts(page), n);
  } finally { await close(); }
});

test("reconfirm after edit asks", async () => {
  const { page, close } = await openApp();
  try {
    await toConvert(page);
    await confirm(page);
    await page.click("#stepbar [data-step=edit]");
    await page.evaluate(() => { const S = window.__pk.S; S.sel = new Set([S.parts[0].id]); window.__pocchi.deleteSelected(); });
    await page.click("#stepbar [data-step=convert]");
    await changeScale(page, "BLOCK");
    await pressConfirm(page);
    await page.waitForSelector("#dlg-confirm[open]", { timeout: 5000 });
    await page.click("#dlg-confirm [data-answer=yes]");
    await page.waitForFunction(() => document.querySelector("#pv-tag").hidden, null, { timeout: 10000 });
    const expected = await page.evaluate(() => window.__pocchi.convertModel(window.__pk.CV.model.root, window.__pk.CV.model.ext, window.__pocchi.convertOptions()).parts.length);
    assert.equal(await nParts(page), expected);
  } finally { await close(); }
});

test("revisiting convert keeps edits", async () => {
  const { page, close } = await openApp();
  try {
    await toConvert(page);
    await confirm(page);
    await page.click("#stepbar [data-step=edit]");
    await page.evaluate(() => { const S = window.__pk.S; S.sel = new Set([S.parts[0].id]); window.__pocchi.deleteSelected(); });
    const n = await nParts(page);
    await page.click("#stepbar [data-step=convert]");
    await page.waitForTimeout(500);
    await page.click("#step-next");
    await page.waitForTimeout(500);
    assert.equal(await page.$eval("#dlg-confirm", (d) => d.open), false);
    assert.equal(await nParts(page), n);
    assert.equal(await step(page), "edit");
  } finally { await close(); }
});

test("leaving convert discards preview", async () => {
  const { page, close } = await openApp();
  try {
    await toConvert(page);
    await confirm(page);
    const n = await nParts(page);
    await cvShow(page, "#cv-mc-scale");
    await page.selectOption("#cv-mc-scale", "BLOCK");
    await page.click("#stepbar [data-step=edit]");
    await page.waitForTimeout(1000);
    assert.equal(await nParts(page), n);
    await page.click("#stepbar [data-step=convert]");
    await page.waitForTimeout(500);
    assert.equal(await tagShown(page), false);
  } finally { await close(); }
});

test("no convert dialog left", async () => {
  const { page, close } = await openApp();
  try {
    assert.equal(await page.evaluate(() => document.getElementById("dlg-convert")), null);
  } finally { await close(); }
});
