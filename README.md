# モンコレ図鑑サイト

## フォルダ構成
| ファイル | 役割 |
|---|---|
| `index.html` | 画面の構造（見出し・説明文・レイドボス欄・全キャラ一覧の表など） |
| `style.css` | デザイン（以前のHTML内の `<style>` を出現順にそのまま連結。順番を変えると見た目が変わります） |
| `script.js` | 機能（検索・並び替え・比較・レベル/凸計算・CSV出力など） |
| `data/characters.json` | **キャラのデータ**（通常80・伝説10・幻15・ボス1、未確定事項、画像のパス） |
| `data/raid.json` | レイドボス（ボス戦の難易度・推奨DPS・人数別HP・色別の割合） |
| `images/` | キャラ画像（WebP）とロゴ |
| `tools/build_html_blocks.py` | JSONから `index.html` の静的ブロックを作り直すツール |

## カテゴリ（タブ）
- 画面上部の「キャラ図鑑」「特殊能力キャラ」「ボス戦」で表示を切り替える。キャラ図鑑には件数カード・入手ルール・図鑑データ、特殊能力キャラには能力を持つキャラのカード一覧（画像・名前・紹介文。押すと詳細画面）、ボス戦にはレイドボス欄が入る。
- 特殊能力キャラの一覧は `script.js` が `data/characters.json` から自動で作る（伝説は `effect` が入っているキャラ、幻は `shouldShowAbility` の対象、ボス）。紹介文もデータから自動生成。能力を足したいキャラは `effect` を書けば載る（幻は `phantomAbilityNames` にも名前を足す）。「未確定の情報」と全キャラ一覧の表は両方で表示される。
- どの欄がどちらに属すかは `index.html` の `data-tab="chars"` / `data-tab="boss"` で決まる。切り替えの処理は `script.js` の「カテゴリ切り替え」。
- `https://…/#boss` / `#ability` で開くと、ボス戦 / 特殊能力キャラのタブから始まる。JavaScriptが動かない環境では全部の欄が表示される。

## データの直し方
1. キャラの数値・能力 → `data/characters.json` を編集（例: `legends` の中の `ヤマタノコロチ` の `effect`）
2. レイドボスのHPなど → `data/raid.json` を編集（`hp` に `"3": "1,234,567"` のように足すと「未提供」が数値に変わる）。サイコロの出目と攻撃倍率の表も `data/raid.json` の `dice` にある
3. 検索エンジン向けの静的ブロック（レイドボス欄・全キャラ一覧の表）を更新する:
   `python3 tools/build_html_blocks.py`
   （`--check` を付けると、書き換えずに一致/差分だけ確認できる）
4. 画面上のカード表示は `script.js` が `data/characters.json` から作るので、1 だけで反映される。
5. 攻撃力が増える能力のキャラを足すときは、`script.js` の `ABILITY_POWER_MULTIPLIERS` に名前と倍率を1行足す。

## 画像を足すとき
`images/` に `legend-11.webp` のように置き、`data/characters.json` の `image_paths` に `"legend-11": "images/legend-11.webp"` を足す。

## 動かし方
- **公開**: フォルダの中身をそのままGitHub Pagesなどに置く。
- **手元で確認**: このフォルダで `python3 -m http.server` を実行し、表示されたURL（`http://localhost:8000/`）をブラウザで開く。
- `index.html` をダブルクリックで直接開くと、ブラウザの制限でデータを読み込めず動きません（画面に案内が出ます）。
