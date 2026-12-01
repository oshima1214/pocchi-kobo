# 5 つのステップと左右 2 画面 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 上のメニューを ①ひらく ②変換 ③編集 ④準備 ⑤組立て にし、①②では作業台を左右 2 画面 (元の 3D / レゴ) にし、続きを作れる `.pocchi` 形式で保存・ひらけるようにする。

**Architecture:** 1 ファイルの `index.html` (three.js、モジュールスクリプト) を組み替える。今の変換ダイアログのプレビュー (`PV`: canvas 2 枚・カメラ共有) を作業台の上の「2 画面」(`#split`) に移し、①②の間だけ見せる。変換ダイアログの設定は ②の左の欄に移し、ダイアログはなくす。保存の状態の書き出し・読み込みを関数に分け、前回の続き (localStorage) と `.pocchi` (zip) の両方で使う。

**Tech Stack:** three.js 0.160.0 (CDN)、JSZip 3.10.1 (CDN)、テストは Node の `node:test` + Playwright (環境に入っている `require('playwright')`)。

**Spec:** `docs/superpowers/specs/2026-12-01-five-steps-split-view-design.md`

## Global Constraints

- 画面の表記: 段階バーは「ひらく / 変換 / 編集 / 準備 / 組立て」、段階の id は `open / convert / edit / parts / build` (`parts` `build` は今の id のまま。localStorage `pocchi-kobo-step` の古い値もそのまま通る)
- 左の元の 3D を出すのは `open` と `convert` だけ。`edit` `parts` `build` は作業台いっぱいにレゴ
- 幅 860px 以下 (今のスマホの境目 `matchMedia("(max-width: 860px)")`) では 2 画面を上下 (上: 元の 3D、下: レゴ)
- 変換のプレビュー (確定前) は半透明 + 「プレビュー (まだ確定していません)」の札。確定後は普通の色。①②の右の画面は見るだけ (回す・拡大のみ)
- 元の 3D モデルは 1 つだけ扱う (複数グループが残っていたら、最後に変換したもの)
- 確定し直すとき: 変換で作った部品に編集の直しがあれば「編集での直しは消えます。作り直しますか？」と確かめる。手で置いた部品は残す。「元に戻す」で戻せる
- レゴのモデルがあるときに別の 3D モデル・`.pocchi`・`.ldr` を開くとき: 「今のモデルを閉じて開きます。保存していない変更は消えます」と確かめて、左右とも入れ替える (`.ldr` も足さずに入れ替え)
- `.pocchi` = zip。`project.json` + `source/<元のファイル>`。サンプルから作ったものはファイルを入れず名前だけ
- 部品の組み合わせ・組み立てチェック・AR・部品表の中身は変えない
- 文言は短く、はじめての人に分かる日本語。コメントも今のファイルにならって日本語

## Review Focus

1. **前回の続きを開いたとき (リロード)**: 最後にいた段階に戻る。元のモデルが読み戻せず ①② だったら ③編集へ。→ Task 6 のテスト `resume falls back to edit without source`
2. **プレビュー計算中にステップを移る・別のファイルを開く**: 古いプレビューが右に残ったり、確定されたりしない。→ Task 5 のテスト `leaving convert discards preview`
3. **元のモデルがない `.pocchi` / `.ldr` / 自由に作った後**: ②変換が押せず、左は空の案内。→ Task 4・6 のテスト
4. **スマホ幅 375px で 2 画面**: 上下に並び、どちらも高さが 120px 以上ある。→ Task 3 のテスト `split stacks on phone`
5. **確定 → 編集で直す → 変換に戻って何も変えずに次へ**: 確かめの画面は出ず、直しは消えない (確定を押したときだけ作り直す)。→ Task 5 のテスト `revisiting convert keeps edits`

---

## ファイルの分け方

- Modify: `index.html` (全部ここ。今のパターンどおり 1 ファイル)
- Create: `package.json` (テスト用: devDependencies `three@0.160.0` `jszip@3.10.1`、`"test": "node --test tests/"`)
- Create: `tests/helpers.mjs` (静的サーバー・CDN を node_modules へつなぐ・ページを開く)
- Create: `tests/fixtures/` (`tri.glb`、`house.mcstructure` — 今回のセッションで作ったものをコピー)
- Create: `tests/steps.test.mjs`、`tests/split.test.mjs`、`tests/open.test.mjs`、`tests/convert.test.mjs`、`tests/pocchi.test.mjs`
- Modify: `README.md` (使い方の流れと `.pocchi`)

テスト用の見える窓: `index.html` の終わりで `window.__pk = { S, get step() { return S.step; }, CV }` を出す (テストからの読み取り専用。動作は変えない)。

---

### Task 1: テストの土台

**Files:**
- Create: `package.json`, `tests/helpers.mjs`, `tests/fixtures/tri.glb`, `tests/fixtures/house.mcstructure`, `tests/smoke.test.mjs`
- Modify: `index.html` (末尾に `window.__pk`)

**Interfaces:**
- Produces: `openApp({ viewport?: {width, height}, device?: string, storage?: object }) -> Promise<{ page, close() }>` (`tests/helpers.mjs`)。タイトル画面が消えるまで待つ。`storage` は開く前に localStorage へ入れる。CDN (jsdelivr の three、cdnjs の jszip、Google Fonts) は `node_modules` か空の応答につなぐ。サーバーはリポジトリの根を空きポートで出す
- Produces: `fixture(name) -> string` (絶対パス)
- Produces: `window.__pk`

- [ ] **Step 1: smoke テストを書く** — `tests/smoke.test.mjs` の `app boots`: `openApp()` 後、`page.evaluate(() => !!window.__pk && __pk.step)` が `"open"`、pageerror が 0 件
- [ ] **Step 2: 失敗を確かめる** — Run: `npm install && npm test` / Expected: FAIL (`__pk` がない)
- [ ] **Step 3: `helpers.mjs` と `window.__pk` を書く**
- [ ] **Step 4: 通ることを確かめる** — Run: `npm test` / Expected: PASS
- [ ] **Step 5: Commit** — `git add package.json tests index.html && git commit -m "テストの土台 (Playwright)"`。`node_modules` は `.gitignore` に入れる

### Task 2: 5 つのステップと左の欄の形

**Files:**
- Modify: `index.html` — `STEPS` (1897 行付近)、`stepEnabled`、`refreshStepper`、`selectStep`、`<aside class="side">` の各 `section.panel` (526〜666 行)
- Test: `tests/steps.test.mjs`

**Interfaces:**
- Produces: `STEPS` = `[{id:"open",label:"ひらく"},{id:"convert",label:"変換"},{id:"edit",label:"編集"},{id:"parts",label:"準備"},{id:"build",label:"組立て"}]`
- Produces: `stepEnabled(id, { parts: number, source: boolean }) -> boolean` — `open` と `edit` はいつも、`convert` は `source`、`parts` `build` は `parts > 0`
- Produces: `hasSource() -> boolean` (元の 3D モデルがあるか: `CV.model` が入っている)
- Produces: 各 `section.panel` の先頭に `<p class="step-lead">` (概要 1〜2 行)。新しい `<section class="panel" id="step-convert" data-step-panel hidden>` (中身は Task 5 で入れる。ここでは概要だけ)
- Produces: `side-foot` の主ボタン `#step-next` の文字 = `次へ：<次の段階の label> →`。`convert` だけは Task 5 で「確定」に替える

概要の文面 (この文のとおり):
- ひらく: 「ブロックにしたい 3D モデルか、保存したファイル (.pocchi) を選びます。サンプルや、何もないところから作ることもできます。」
- 変換: 「3D モデルをレゴのブロックに置き換えます。大きさや使う部品を決めて「確定」を押してください。」
- 編集: 「ブロックを足したり、動かしたり、色を変えたりして仕上げます。」
- 準備: 「組み立てに使う部品の一覧です。手元にそろえましょう。」
- 組立て: 「1 段ずつ (1 個ずつ) 組み立て方を見ながら、本物のブロックを積みます。」

- [ ] **Step 1: テストを書く** — `steps.test.mjs`
  - `stepbar shows five steps`: `#stepbar button[data-step]` の文字 (`.sl`) が `["ひらく","変換","編集","準備","組立て"]`
  - `convert disabled without source`: 起動直後、`[data-step=convert]` が disabled、`[data-step=edit]` は押せる、`[data-step=parts]` は disabled
  - `each step has a lead`: 5 つの `section.panel` すべてに空でない `.step-lead`
  - `legacy step id still opens`: storage `pocchi-kobo-step = "build"` と部品 1 個の `pocchi-kobo-v1` で開くと `__pk.step === "build"`
- [ ] **Step 2: 失敗を確かめる** — Run: `npm test -- tests/steps.test.mjs` / Expected: FAIL
- [ ] **Step 3: 実装する** — 今の「ひらく」の中の「変換しなおす」欄 (`#reconv`) と「編集せずに部品をそろえる」(`#skip-edit-row`) はこの Task で消す (`#reconv` の「元のモデルを重ねて表示」`#opt-source` は「編集」の欄の終わりへ移す)。`refreshStepper` は `source: hasSource()` を渡す
- [ ] **Step 4: 通ることを確かめる** — Run: `npm test` / Expected: PASS (smoke も)
- [ ] **Step 5: Commit** — `"段階を 5 つに (ひらく・変換・編集・準備・組立て) と各段階の概要"`

### Task 3: 作業台の左右 2 画面

**Files:**
- Modify: `index.html` — `#stage` の中に `#split` を足す。`PV` (`initPreview` 5688 行付近、`renderPreviewViews`、`showPreviewModel`) の canvas `pv-src` `pv-out` を変換ダイアログから `#split` へ移す。CSS
- Test: `tests/split.test.mjs`

**Interfaces:**
- Produces: DOM `#split` > `.pane#pane-src` (`canvas#pv-src`、`.pane-empty` 「ここに元の 3D モデルが出ます」) と `.pane#pane-out` (`canvas#pv-out`、`.pane-empty` 「変換するとレゴのモデルが出ます」、`.pane-tag#pv-tag` 「プレビュー (まだ確定していません)」 hidden)
- Produces: `setSplit(on: boolean)` — `body.split-on` を付け外しし、`#view` (作業台の canvas)・道具のバーを隠す / 戻す。`selectStep` から `id === "open" || id === "convert"` で呼ぶ
- Produces: `showSource(model | null)` — 左に元のモデル (今の `showPreviewModel` の前半: 材質の複製・カメラ合わせ) を出す / 消す。空なら `#pane-src .pane-empty` を見せる
- Produces: `showOut(parts: Part[] | null, ghost: boolean)` — 右に部品を描く (今の `updatePreview` の InstancedMesh を作る部分を関数にする)。`ghost` なら材質を `transparent: true, opacity: 0.4` にし `#pv-tag` を見せる。null なら空の案内
- Consumes: `hasSource()` (Task 2)

右の画面は OrbitControls だけで、選ぶ・動かすはつながない (今の PV と同じ)。2 つのカメラ共有は今の `PV.camera` のまま。

- [ ] **Step 1: テストを書く** — `split.test.mjs`
  - `split visible only in open and convert`: 起動直後 `#split` が見え `#view` は見えない。`[data-step=edit]` を押すと `#split` は見えず `#view` が見える
  - `empty placeholders`: 起動直後、2 つの `.pane-empty` が見えて、上の文言どおり
  - `split side by side on desktop`: 1300×860 で `#pane-src` の右端 <= `#pane-out` の左端
  - `split stacks on phone`: 375×812 で `#pane-src` の下端 <= `#pane-out` の上端、両方の高さ >= 120
- [ ] **Step 2: 失敗を確かめる** — Expected: FAIL
- [ ] **Step 3: 実装する**
- [ ] **Step 4: 通ることを確かめる** — Run: `npm test` / Expected: PASS
- [ ] **Step 5: Commit** — `"作業台を左右 2 画面に (ひらく・変換の間)"`

### Task 4: ①ひらく の流れ (入れ替えの確かめ)

**Files:**
- Modify: `index.html` — `openFiles`、`importLdr`、`openSample`、「自由に作る」、`#step-open` の欄。確かめの小さな `<dialog id="dlg-confirm">`
- Test: `tests/open.test.mjs`

**Interfaces:**
- Produces: `askConfirm(message: string, okLabel: string) -> Promise<boolean>` (`#dlg-confirm`、「やめる」と okLabel のボタン)
- Produces: `closeModel()` — 部品・グループ・元のモデルをすべて閉じる (`edit()` の中で行い「元に戻す」で戻せる)。`CV.model = null`、`S.sources.clear()`、`showSource(null)`、`showOut(null)`
- Produces: `async confirmReplace() -> boolean` — 部品か元のモデルがあるときだけ `askConfirm("今のモデルを閉じて開きます。保存していない変更は消えます", "閉じて開く")`。何もなければ `true`
- Produces: 3D モデル (・.mcstructure) を開いたら: `confirmReplace` → `closeModel` → `CV.model = model` → `showSource(model)`。段階は ①のまま (`次へ：変換 →` が押せる)。変換ダイアログは開かない
- Produces: `.ldr` を開いたら: `confirmReplace` → `closeModel` → 今の取り込み → ③編集へ
- Produces: サンプル: 3D モデルと同じ (左に出て ①のまま)。「自由に作る」: `confirmReplace` → `closeModel` → ③編集 (今どおり置く道具)
- Consumes: `showSource`, `showOut` (Task 3)

- [ ] **Step 1: テストを書く** — `open.test.mjs`
  - `opening a model shows it on the left only`: `tri.glb` を `#file-open` に入れる → `#pane-src .pane-empty` が隠れ、`#pane-out .pane-empty` は見えたまま、`__pk.S.parts.length === 0`、`__pk.step === "open"`、`[data-step=convert]` が押せる
  - `opening over existing model asks first`: 部品 1 個入りの storage で起動 → `tri.glb` を開く → `#dlg-confirm` が開く。「やめる」→ 部品は 1 個のまま。もう一度開いて「閉じて開く」→ 部品 0 個、左にモデル
  - `ldr replaces instead of adding`: 部品 1 個 → 2 部品の `.ldr` (テストの中で文字列から作る) を開いて確かめに OK → 部品 2 個、`__pk.step === "edit"`、`[data-step=convert]` は disabled
  - `free build goes to edit`: 「自由に作る」→ `__pk.step === "edit"`
- [ ] **Step 2: 失敗を確かめる** — Expected: FAIL
- [ ] **Step 3: 実装する**
- [ ] **Step 4: 通ることを確かめる** — Run: `npm test` / Expected: PASS
- [ ] **Step 5: Commit** — `"ひらく: 左に元のモデルだけを出す・入れ替える前に確かめる"`

### Task 5: ②変換 (設定を左の欄へ・プレビュー・確定)

**Files:**
- Modify: `index.html` — `#dlg-convert` の `.cv-opts` の中身を `#step-convert` へ移し、`<dialog id="dlg-convert">` を消す。`openConvertDialog` `openReconvertDialog` `schedulePreview` (`$("dlg-convert").open` を `S.step === "convert"` に)、`updatePreview`、`runConvert`、`reconvertGroup`、`PREVIEW` の表示先 (`dataset.preview` は `#split` へ)
- Test: `tests/convert.test.mjs`

**Interfaces:**
- Consumes: `showOut(parts, ghost)` (Task 3)、`hasSource()` (Task 2)、`askConfirm` (Task 4)
- Produces: `enterConvert()` — `onEnterStep("convert")` から。確定済みのグループがあればその設定を欄へ入れ (`openReconvertDialog` の設定の入れ方を使う) `showOut(確定した部品, false)`。なければ `showOut(null)` にして `schedulePreview(0)`
- Produces: 設定を変えたとき: `schedulePreview()` → 計算後 `showOut(res.parts, true)`。主ボタン `#step-next` は「確定」(`cv-confirm` クラス)
- Produces: `async confirmConvert()` — 初めて: `runConvert(convertOptions())`。確定済みがあり、設定が同じで右がゴーストでなければ何もせず `次へ`。違えば `groupEdited(name)` が true のとき `askConfirm("編集での直しは消えます。作り直しますか？", "作り直す")`、OK で `reconvertGroup`。確定後 `showOut(確定した部品, false)`、主ボタンは `次へ：編集 →`
- Produces: `groupSig(name) -> string` — そのグループの部品 (part・color・x・y・z・rot) を並べ替えてつないだ文字列。`runConvert` / `reconvertGroup` の直後に `S.groups.get(name).conf.sig` へ入れる
- Produces: `groupEdited(name) -> boolean` — `groupSig(name) !== conf.sig` (conf.sig がない古いデータは false)
- Produces: ②を離れるとき (`onLeaveStep("convert")`): 計算中のプレビューは捨てる (`PV.seq++`、`clearTimeout(PV.timer)`)

確定後に変換の自動移動はしない (今の `runConvert` の `selectStep("open")` は消す)。

- [ ] **Step 1: テストを書く** — `convert.test.mjs` (`house.mcstructure` を使う。速い)
  - `preview is ghost before confirm`: 開いて ②へ → 計算を待つ → `#pv-tag` が見え、`__pk.S.parts.length === 0`
  - `confirm makes it real`: 主ボタン (確定) → `__pk.S.parts.length > 0`、`#pv-tag` は隠れ、主ボタンの文字が `次へ：編集 →`
  - `changing option shows ghost again`: 確定後に `#cv-mc-scale` を `BLOCK` に → `#pv-tag` が見え、部品数は確定時のまま
  - `reconfirm after edit asks`: 確定 → ③へ → `#btn-selall` と `#btn-del` で 1 個以上消す → ②へ → `#cv-mc-scale` を変えて確定 → `#dlg-confirm` が開く。「作り直す」で部品数が新しい設定の数になる
  - `revisiting convert keeps edits`: 確定 → ③で部品を 1 個消す → ②へ (設定は変えない) → 主ボタン → `#dlg-confirm` は開かず、部品数は消した後のまま、`__pk.step === "edit"`
  - `leaving convert discards preview`: ②で設定を変えてすぐ ③ (確定済みがあるとき) → 1 秒待つ → 部品数は確定時のまま、②に戻ると `#pv-tag` は隠れている
  - `no convert dialog left`: `document.getElementById("dlg-convert") === null`
- [ ] **Step 2: 失敗を確かめる** — Expected: FAIL
- [ ] **Step 3: 実装する**
- [ ] **Step 4: 通ることを確かめる** — Run: `npm test` / Expected: PASS
- [ ] **Step 5: Commit** — `"変換を 1 つの段階に: 左の欄で設定、右にプレビュー、確定で作る"`

### Task 6: `.pocchi` 形式と前回の続き

**Files:**
- Modify: `index.html` — `saveLocal` / `loadLocal` (3550 行付近)、元のモデルの読み戻し (`restoreSources` 付近 3480 行)、書き出しの画面 `#dlg-export` に `.pocchi` を足す、`openFiles` で `.pocchi`、`accept` に `.pocchi`、起動時の段階の決め方 (6594 行付近)
- Test: `tests/pocchi.test.mjs`

**Interfaces:**
- Produces: `serializeState() -> object` (今の `saveLocal` の JSON の中身そのまま) と `applyState(d: object) -> boolean` (今の `loadLocal` の中身)。`saveLocal` / `loadLocal` はこれを使う
- Produces: `async buildPocchi() -> Blob` — zip: `project.json` = `{ format: "pocchi", version: 1, name: S.lastName, step: S.step, state: serializeState(), source: null | { sample: key } | { files: [name, ...] } }`、`source/<name>` に元のファイル (`CV.model.files` の buffer)
- Produces: `async openPocchi(file: File)` — `confirmReplace` → `closeModel` → `applyState(project.state)` → 元のモデルがあれば読み込んで `CV.model` と `S.sources` (frame は今の読み戻しと同じく `voxelizeModel` で求める) → `showSource` → ③編集へ。`format !== "pocchi"` や `version > 1` は「このファイルは読めません」
- Produces: 書き出しの画面の種類に `<input type=radio name=ex-kind value="pocchi">` 「.pocchi (続きを作れる形式・おすすめ)」を一番上に、はじめから選ぶ
- Produces: 起動時: 部品があれば保存されていた段階へ。その段階が `open` / `convert` で元のモデルが読み戻せなかったら `edit`

- [ ] **Step 1: テストを書く** — `pocchi.test.mjs`
  - `save and reopen pocchi`: `house.mcstructure` を開いて確定 → ③で部品を 1 個消す → 書き出しで `.pocchi` を保存 (`page.waitForEvent("download")`) → 新しいページで開く → その `.pocchi` を `#file-open` へ → 部品数が保存時と同じ、`__pk.step === "edit"`、`[data-step=convert]` が押せる、②へ行くと `#pane-src .pane-empty` が隠れている
  - `pocchi without source`: 「自由に作る」で部品を 1 個置いて `.pocchi` を保存 → 開き直す → `[data-step=convert]` が disabled
  - `export defaults to pocchi`: 書き出しの画面で checked の `ex-kind` が `pocchi`
  - `rejects foreign zip`: `project.json` に `{format:"other"}` の zip を開く → 「読めません」のトースト、部品数は変わらない
  - `resume falls back to edit without source`: storage に部品 1 個・`pocchi-kobo-step = "convert"`・グループなし で起動 → `__pk.step === "edit"`
- [ ] **Step 2: 失敗を確かめる** — Expected: FAIL
- [ ] **Step 3: 実装する**
- [ ] **Step 4: 通ることを確かめる** — Run: `npm test` / Expected: PASS
- [ ] **Step 5: Commit** — `".pocchi 形式で保存・ひらく (元の 3D モデルごと)"`

### Task 7: 仕上げと全体の確認

**Files:**
- Modify: `index.html` (ヘルプ `#dlg-help` の段階の説明・トーストの古い言い回し「部品をそろえる」「組み立てる」「変換しなおす」を新しい名前へ)、`README.md`
- Test: 既存の手元スクリプトの考え方を `tests/regress.test.mjs` に

- [ ] **Step 1: テストを書く** — `regress.test.mjs`
  - `build step still works`: `house.mcstructure` を確定 → ⑤組立て → `#bb-next` を 2 回 → 例外なし、`#buildctl` が見える
  - `parts list renders`: ④準備 → `#plist tr` が 1 行以上
  - `no old step names`: `document.body.innerText` に「部品をそろえる」「変換しなおす」が含まれない
  - `ipad accept`: `iPad (gen 7)` で `#file-open` に `accept` がない (前の修正が残っている)
- [ ] **Step 2: 失敗を確かめる** — Expected: `no old step names` が FAIL
- [ ] **Step 3: 文言と README を直す**
- [ ] **Step 4: 全部通ることを確かめる** — Run: `npm test` / Expected: PASS。375px と 1300px のスクリーンショットを ①〜⑤ で撮って目で見る
- [ ] **Step 5: Commit して push** — `"段階の名前をそろえる・README"`、`git push origin main`
