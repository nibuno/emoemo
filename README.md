# emoemo

Slack / Discord 向けのカスタム絵文字をブラウザで作れる、かんたん emoji メーカー。

**公開先**: https://nibuno.github.io/emoemo/

![emoemo](./public/ogp.png)

## 特徴

- 「ひとこと」で文字を 128×128 の PNG に保存
- 「コマ送り」で複数の言葉を順番に表示する GIF を作成
- 「動く文字」を開くと8種類の作例を表示。テキストを入力すると自分の言葉で見比べられ、選んだ動きを Slack のライト・ダーク両方でプレビューして GIF で保存
- 複数フォント・カラーのプレビューを並べて比較しながら選択
- 「AIにおまかせ」ボタンで入力テキストに合うフォントと色を AI が提案。「動く文字」では動きも一緒に選択
- 入力した文字から絵文字の名前（`確認中` → `kakuninchuu`）を作り、ファイル名に使う。漢字の読みは[自作の小さなモデル](./docs/yomi-2026-12.md)がブラウザ内で推定する（[データの出典とライセンス](./public/yomi-license.txt)）
- ブラウザ内で完結（「AIにおまかせ」実行時のみ外部エンドポイントにテキストを送信）

## 技術スタック

- フロントエンド: React + TypeScript + Vite + Tailwind CSS（Canvas API で描画）
- 「AIにおまかせ」バックエンド: [emoemo-proxy](https://github.com/nibuno/emoemo-proxy)（Cloudflare Workers + Workers AI）

## 開発

```bash
npm install
npm run dev      # http://localhost:5173/emoemo/
npm run build
npm run lint
npm run preview
```

## 環境変数

`VITE_AUTO_STYLE_ENDPOINT` に emoemo-proxy の URL を設定する。未設定の場合は「AIにおまかせ」ボタンのみエラーになり、他の機能は通常どおり動作する。

```sh
cp .env.example .env.local
# .env.local を編集
```

### ⚠️ VITE_* は公開前提
`VITE_` で始まる環境変数は **Vite のビルド時にバンドル JS へ焼き込まれる**。デプロイ後はブラウザの DevTools から誰でも参照できる公開情報になる。

- 公開して問題ない値（API エンドポイントの URL など）のみ `VITE_*` に入れる
- API キー・トークン・シークレット等は **絶対に `VITE_*` に入れない**。Workers 側など非公開な場所に置く
- `.env.production` は GitHub にコミット済み（URL は公開情報のため）。`.env.local` は gitignore 継続

### Sentry のソースマップ

GitHub のリポジトリ設定で Actions secret `SENTRY_AUTH_TOKEN` に、Sentry 組織 `tatsuya-nibuno` のプロジェクト `emoemo` にソースマップをアップロードできるトークンを登録する。次回の `main` のデプロイから、Sentry は新しいエラーのスタックを元の TypeScript の行・列に戻せる。トークン未登録時は通常のビルドを配信する。

デプロイは JS とマップに同じ Debug ID を付け、Sentry の処理完了後に `.map` を除いて GitHub Pages に配信する。アップロードに失敗した場合はそのビルドの配信を中止する。アップロードの結果は Sentry のプロジェクト設定の「Source Maps → Artifact Bundles」で確認できる。

## ディレクトリ構成

```
src/
├── components/   UI コンポーネント
├── hooks/        カスタムフック
├── utils/        描画・API クライアント
├── types/        型定義
└── constants.ts  フォント・カラー定義
```

## 補足

TypeScript 学習を兼ねた個人プロジェクトです。Issue は歓迎しますが、PR は事前にご相談ください。AI エージェント向けの開発ガイドラインは [AGENTS.md](./AGENTS.md) を参照。
