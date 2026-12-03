// テストの土台: リポジトリの根を出す小さなサーバーと、アプリを開いたページ
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { after } from "node:test";

const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".json": "application/json" };

export const fixture = (name) => path.join(ROOT, "tests", "fixtures", name);

let _server = null;
function serve() {
  if (_server) return _server;
  _server = new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => { srv.unref(); resolve(`http://127.0.0.1:${srv.address().port}`); });
  });
  return _server;
}

let _browser = null, _camBrowser = null;
async function browser(camera = false) {
  if (camera) {  // 作り物のカメラ (AR のテスト用)
    if (!_camBrowser) _camBrowser = chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
    return await _camBrowser;
  }
  if (!_browser) _browser = chromium.launch();
  return await _browser;
}
after(async () => {
  for (const p of [_browser, _camBrowser]) if (p) await (await p).close();
  _browser = _camBrowser = null;
});

// アプリを開く。storage: 開く前に localStorage へ入れる {キー: 文字列}
export async function openApp({ viewport = { width: 1300, height: 860 }, device = null, storage = null, camera = false } = {}) {
  const base = await serve();
  const b = await browser(camera);
  const opts = device ? { ...devices[device], acceptDownloads: true } : { viewport, acceptDownloads: true };
  if (camera) opts.permissions = ["camera"];
  const ctx = await b.newContext(opts);
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/three@0\.160\.0\//, (r) => {
    const rel = r.request().url().split("three@0.160.0/")[1];
    r.fulfill({ path: path.join(ROOT, "node_modules/three", rel), contentType: "application/javascript" });
  });
  await ctx.route(/cdnjs\.cloudflare\.com.*jszip/, (r) => r.fulfill({ path: path.join(ROOT, "node_modules/jszip/dist/jszip.min.js"), contentType: "application/javascript" }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ body: "", contentType: "text/css" }));
  if (storage) await ctx.addInitScript((s) => { if (!sessionStorage.getItem("__seeded")) { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem("__seeded", "1"); } }, storage);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/index.html");
  await page.waitForFunction(() => window.__pk && !document.getElementById("splash"), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  return { page, ctx, errors, close: () => ctx.close() };
}

// 部品 n 個の「前回の続き」
export function savedParts(n = 1, extra = {}) {
  const parts = Array.from({ length: n }, (_, i) => ({ id: i + 1, part: "3001.dat", color: 4, x: i * 80, y: -24, z: 0, rot: 0 }));
  return { "pocchi-kobo-v1": JSON.stringify({ parts, nextId: n + 1, groups: [] }), ...extra };
}

// 変換の設定画面: sel のある部品のページを出す (しまっていれば「変換し直す」で開く)
export async function cvShow(page, sel) {
  if (await page.$eval("#cvw", (e) => e.hidden)) await page.click("#cv-redo");
  const pg = await page.$eval(sel, (e) => e.closest(".cvw-page").dataset.page);
  await page.click(`#cvw-tabs [data-page=${pg}]`);
}
// 変換の設定画面の「確定」(最後のページにある)
export async function pressConfirm(page) {
  if (await page.$eval("#cvw", (e) => e.hidden)) await page.click("#cv-redo");
  await page.click("#cvw-tabs [data-page=parts]");
  await page.click("#cvw-confirm");
}
