import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp, savedParts } from "./helpers.mjs";

test("stepbar shows five steps", async () => {
  const { page, close } = await openApp();
  try {
    const labels = await page.$$eval("#stepbar button[data-step] .sl", (els) => els.map((e) => e.textContent));
    assert.deepEqual(labels, ["ひらく", "変換", "編集", "準備", "組立て"]);
  } finally { await close(); }
});

test("convert disabled without source", async () => {
  const { page, close } = await openApp();
  try {
    const dis = (id) => page.$eval(`#stepbar [data-step=${id}]`, (b) => b.disabled);
    assert.equal(await dis("convert"), true);
    assert.equal(await dis("edit"), false);
    assert.equal(await dis("parts"), true);
  } finally { await close(); }
});

test("each step has a lead", async () => {
  const { page, close } = await openApp();
  try {
    const leads = await page.$$eval("section.panel[data-step-panel]", (els) => els.map((e) => (e.querySelector(".step-lead") || {}).textContent || ""));
    assert.equal(leads.length, 5);
    for (const t of leads) assert.ok(t.trim().length > 0);
  } finally { await close(); }
});

test("legacy step id still opens", async () => {
  const { page, close } = await openApp({ storage: savedParts(1, { "pocchi-kobo-step": "build" }) });
  try {
    assert.equal(await page.evaluate(() => window.__pk.step), "build");
  } finally { await close(); }
});
