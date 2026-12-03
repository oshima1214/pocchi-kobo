// 赤く塗った四隅の見つけ方 (2026-12-03 にもらった写真の実際の色で)
import { test } from "node:test";
import assert from "node:assert/strict";
import { openApp } from "./helpers.mjs";

// 背景色 bg の W×H の絵に、[x, y, size, color] の四角を描いて findRedBlobs にかける
async function blobs(page, W, H, bg, spots) {
  return page.evaluate(({ W, H, bg, spots }) => {
    const d = new Uint8ClampedArray(W * H * 4);
    const put = (x, y, c) => { const i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, bg);
    for (const [x0, y0, n, c] of spots) for (let y = y0; y < y0 + n; y++) for (let x = x0; x < x0 + n; x++) put(x, y, c);
    return window.__pocchi.findRedBlobs(d, W, H).map((b) => [Math.round(b.x), Math.round(b.y)]);
  }, { W, H, bg, spots });
}
const PLATE = [164, 162, 174], DOT = [164, 97, 103], DOT2 = [147, 95, 104];
const SKIN = [166, 116, 110], SKIN_BG = [170, 127, 124], WHEEL = [200, 99, 90], MOUSE = [94, 90, 96];

test("dull painted corners on a gray plate are found", async () => {
  const { page, close } = await openApp();
  try {
    const got = await blobs(page, 200, 120, PLATE, [[20, 20, 3, DOT], [170, 25, 3, DOT2], [30, 100, 2, DOT], [175, 95, 4, DOT2]]);
    assert.equal(got.length, 4, JSON.stringify(got));
  } finally { await close(); }
});

test("red dots on a green plate are still found", async () => {
  const { page, close } = await openApp();
  try {
    const got = await blobs(page, 200, 120, [40, 140, 60], [[20, 20, 3, [210, 30, 35]], [170, 25, 3, [210, 30, 35]]]);
    assert.equal(got.length, 2, JSON.stringify(got));
  } finally { await close(); }
});

test("skin and a red mouse wheel are not taken for corners", async () => {
  const { page, close } = await openApp();
  try {
    // 肌の中の少し赤い所 (まわりも肌)、濃い灰色のマウスの中の赤いホイール (実際の写真の色)
    const got = await blobs(page, 200, 120, PLATE, [[10, 10, 30, SKIN_BG], [20, 20, 4, SKIN], [120, 60, 30, MOUSE], [132, 70, 3, WHEEL], [132, 73, 3, WHEEL]]);
    assert.deepEqual(got, []);
  } finally { await close(); }
});

test("a corner at the plate's edge on a dark table is found", async () => {
  const { page, close } = await openApp();
  try {
    // 左半分が暗い机、右半分が基礎板。角の点は境目にある
    const got = await page.evaluate(() => {
      const W = 120, H = 80, d = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, c = x < 60 || y < 40 ? [90, 80, 70] : [164, 162, 174];
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      }
      for (let y = 40; y < 43; y++) for (let x = 60; x < 64; x++) { const i = (y * W + x) * 4; d[i] = 164; d[i + 1] = 97; d[i + 2] = 103; }
      return window.__pocchi.findRedBlobs(d, W, H).length;
    });
    assert.equal(got, 1);
  } finally { await close(); }
});

test("a big red piece is not taken as a corner", async () => {
  const { page, close } = await openApp();
  try {
    const q = await page.evaluate(() => {
      const pts = [[0.1, 0.1, 9], [0.9, 0.12, 8], [0.88, 0.9, 10], [0.12, 0.88, 9], [1.6, 1.6, 300]];
      return window.__pocchi.pickCornerQuad(pts.map((p) => [...p]));
    });
    assert.ok(q, "found a quad");
    assert.ok(q.every((p) => p[0] < 1 && p[1] < 1), JSON.stringify(q));
  } finally { await close(); }
});

test("a skin-colored patch on the plate is not a corner, vivid orange-red paint still is", async () => {
  const { page, close } = await openApp();
  try {
    // 写真の手の色 (平均 164,126,121) は落とす。照明で橙に寄った鮮やかな赤 (200,60,40) は残す
    const got = await blobs(page, 200, 120, PLATE, [[20, 20, 6, [164, 126, 121]], [150, 80, 3, [200, 60, 40]]]);
    assert.deepEqual(got.map(([x]) => x > 100), [true]);
  } finally { await close(); }
});
