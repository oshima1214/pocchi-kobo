import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp, savedParts, fixture } from "./helpers.mjs";

const hidden = (page, sel) => page.$eval(sel, (e) => e.hidden || getComputedStyle(e).display === "none");
const nParts = (page) => page.evaluate(() => window.__pk.S.parts.length);
const LDR = "0 test\n1 4 0 -24 0 1 0 0 0 1 0 0 0 1 3001.dat\n1 1 80 -24 0 1 0 0 0 1 0 0 0 1 3001.dat\n";

test("opening a model shows it on the left only", async () => {
  const { page, close } = await openApp();
  try {
    await page.setInputFiles("#file-open", fixture("tri.glb"));
    await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
    assert.equal(await hidden(page, "#pane-out .pane-empty"), false);
    assert.equal(await nParts(page), 0);
    assert.equal(await page.evaluate(() => window.__pk.step), "open");
    assert.equal(await page.$eval("#stepbar [data-step=convert]", (b) => b.disabled), false);
  } finally { await close(); }
});

test("opening over existing model asks first", async () => {
  const { page, close } = await openApp({ storage: savedParts(1, { "pocchi-kobo-step": "open" }) });
  try {
    await page.evaluate(() => window.__pocchi.setStep("open"));
    await page.setInputFiles("#file-open", fixture("tri.glb"));
    await page.waitForSelector("#dlg-confirm[open]", { timeout: 5000 });
    await page.click("#dlg-confirm [data-answer=no]");
    await page.waitForTimeout(300);
    assert.equal(await nParts(page), 1);
    await page.setInputFiles("#file-open", fixture("tri.glb"));
    await page.waitForSelector("#dlg-confirm[open]", { timeout: 5000 });
    await page.click("#dlg-confirm [data-answer=yes]");
    await page.waitForFunction(() => document.querySelector("#pane-src .pane-empty").hidden, null, { timeout: 10000 });
    assert.equal(await nParts(page), 0);
  } finally { await close(); }
});

test("ldr replaces instead of adding", async () => {
  const { page, close } = await openApp({ storage: savedParts(1, { "pocchi-kobo-step": "open" }) });
  try {
    await page.evaluate(() => window.__pocchi.setStep("open"));
    await page.setInputFiles("#file-open", { name: "two.ldr", mimeType: "text/plain", buffer: Buffer.from(LDR) });
    await page.waitForSelector("#dlg-confirm[open]", { timeout: 5000 });
    await page.click("#dlg-confirm [data-answer=yes]");
    await page.waitForFunction(() => window.__pk.S.parts.length === 2, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__pk.step), "edit");
    assert.equal(await page.$eval("#stepbar [data-step=convert]", (b) => b.disabled), true);
  } finally { await close(); }
});

test("free build goes to edit", async () => {
  const { page, close } = await openApp();
  try {
    await page.click("#stepbar [data-step=open]");  // 左の欄を開く
    await page.click("#btn-freebuild");
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__pk.step), "edit");
  } finally { await close(); }
});
