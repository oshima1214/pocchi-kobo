import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp } from "./helpers.mjs";

test("app boots", async () => {
  const { page, errors, close } = await openApp();
  try {
    assert.equal(await page.evaluate(() => !!window.__pk && window.__pk.step), "open");
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
