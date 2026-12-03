import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { openApp, savedParts, fixture, cvShow, pressConfirm } from "./helpers.mjs";

const JSZip = createRequire(import.meta.url)("jszip");
const nParts = (page) => page.evaluate(() => window.__pk.S.parts.length);

async function savePocchi(page) {
  await page.click("#btn-save");
  await page.waitForSelector("#dlg-export[open]");
  await page.check("input[name=ex-kind][value=pocchi]");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#ex-form button[value=ok]")]);
  assert.match(dl.suggestedFilename(), /\.pocchi$/);
  return await dl.path();
}

test("save and reopen pocchi", async () => {
  const a = await openApp();
  let file, n;
  try {
    const { page } = a;
    await page.setInputFiles("#file-open", fixture("house.mcstructure"));
    await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
    await page.click("#stepbar [data-step=convert]");
    await page.waitForFunction(() => !document.querySelector("#pv-tag").hidden, null, { timeout: 10000 });
    await pressConfirm(page);
    await page.waitForFunction(() => window.__pk.S.parts.length > 0, null, { timeout: 10000 });
    await page.click("#stepbar [data-step=edit]");
    await page.evaluate(() => { const S = window.__pk.S; S.sel = new Set([S.parts[0].id]); window.__pocchi.deleteSelected(); });
    n = await nParts(page);
    file = await savePocchi(page);
    const copy = file + ".pocchi";
    (await import("node:fs")).copyFileSync(file, copy);
    file = copy;
  } finally { await a.close(); }
  const b = await openApp();
  try {
    const { page } = b;
    await page.setInputFiles("#file-open", file);
    await page.waitForFunction(() => window.__pk.step === "edit" && window.__pk.S.parts.length > 0, null, { timeout: 10000 });
    assert.equal(await nParts(page), n);
    await page.waitForFunction(() => !document.querySelector("#stepbar [data-step=convert]").disabled, null, { timeout: 10000 });
    await page.click("#stepbar [data-step=convert]");
    await page.waitForTimeout(500);
    assert.equal(await page.$eval("#pane-src .pane-empty", (e) => e.hidden), true);
    assert.equal(await page.$eval("#pv-tag", (e) => e.hidden), true);
  } finally { await b.close(); }
});

test("pocchi without source", async () => {
  const a = await openApp({ storage: savedParts(1, { "pocchi-kobo-step": "edit" }) });
  let file;
  try {
    file = await savePocchi(a.page);
    const copy = file + ".pocchi";
    (await import("node:fs")).copyFileSync(file, copy);
    file = copy;
  } finally { await a.close(); }
  const b = await openApp();
  try {
    await b.page.setInputFiles("#file-open", file);
    await b.page.waitForFunction(() => window.__pk.S.parts.length === 1, null, { timeout: 10000 });
    assert.equal(await b.page.evaluate(() => window.__pk.step), "edit");
    assert.equal(await b.page.$eval("#stepbar [data-step=convert]", (x) => x.disabled), true);
  } finally { await b.close(); }
});

test("export defaults to pocchi", async () => {
  const { page, close } = await openApp({ storage: savedParts(1) });
  try {
    await page.click("#btn-save");
    await page.waitForSelector("#dlg-export[open]");
    assert.equal(await page.$eval("input[name=ex-kind]:checked", (r) => r.value), "pocchi");
  } finally { await close(); }
});

test("rejects foreign zip", async () => {
  const zip = new JSZip();
  zip.file("project.json", JSON.stringify({ format: "other" }));
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  const { page, close } = await openApp();
  try {
    await page.setInputFiles("#file-open", { name: "x.pocchi", mimeType: "application/zip", buffer });
    await page.waitForTimeout(800);
    const t = await page.evaluate(() => [...document.querySelectorAll(".toast")].map((e) => e.textContent).join("|"));
    assert.match(t, /読めません/);
    assert.equal(await nParts(page), 0);
  } finally { await close(); }
});

test("resume falls back to edit without source", async () => {
  const { page, close } = await openApp({ storage: savedParts(1, { "pocchi-kobo-step": "convert" }) });
  try {
    assert.equal(await page.evaluate(() => window.__pk.step), "edit");
  } finally { await close(); }
});
