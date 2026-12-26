# 設計方針の記録（2026-12）

「機能が増えてきたので、リファクタリングが必要ではないか」という相談から決めた方針。
Claude（claude-opus-5-6）と Codex（gpt-6.3-astra）が別々にコードを読み、案を突き合わせた。
調査した時点の main は `c1d7867`。行番号はこの時点のもの。

## 結論

全体は作り直さない。`App.tsx` に集まっている次の3つを外に出す。

1. 編集のルール（コマの増減、選択位置、書式の引き継ぎ）→ 純粋関数の reducer
2. ダウンロード → `useDownload`
3. ロゴの演出と絵文字の雨 → `useEmojiRain`

ライブラリは追加しない。

目標は行数を減らすことではない。たとえば「コマを複製する」機能を足すとき、描画・履歴・計測のコードを読まずに、編集のルールを足して単体テストできる状態にする。

## いまの問題

| 問題 | 場所 |
|---|---|
| コマ数の制限や選択位置の補正を、複数のハンドラーが別々に守っている | `App.tsx:279-357` |
| 同じコマを表す型が3つある（`GifFrame`、`SavedEmojiFrame`、`GifRenderFrame`） | `types/gif.ts`、`types/emojiRain.ts`、`gifRenderer.ts` |
| `"gif"` が、コマ送りだけを指す箇所と、動く文字も含む箇所がある | `App.tsx:395`、`App.tsx:578` |
| アプリの中心になる型が、絵文字の雨の型ファイルにある | `types/emojiRain.ts` |
| PNG の描画手順が2か所にある | `App.tsx:421-438`、`emojiImage.ts:18-42` |
| 編集と関係のないロゴの演出が約140行ある | `App.tsx:50-91, 118-140, 201-277` |

### 見つかった不具合（e2e で再現済み）

- 「AIにおまかせ」の応答を待つ間に手で色やフォントを選んでも、届いた提案で上書きされる
- 応答を待つ間に対象のコマを削除し、隣のコマが同じ文字だと、隣のコマに提案が付く

## 方針

### 状態

- 編集中の状態（つくり方、動き、コマ、選択位置、テンポ、背景）は `App` が `useReducer` で持つ
- つくり方ごとに状態を分けない。つくり方を往復しても、入力したコマと選んだ動きを残すため
- おまかせは「どのコマへの提案を待っているか」だけを reducer に持たせる。色の変更やコマの削除などで待ちを消し、待ちがなければ届いた提案を無視する。提案に番号を付け、古い応答と新しい応答も区別する
- 再生中のコマ、おまかせの通信そのもの、GIF プレビュー、ダウンロード中かどうかは reducer に入れず、それぞれのフックが持つ

```ts
interface EditorState {
  mode: CreationMode; // "text" | "sequence" | "motion"
  motion: MotionEffect;
  frames: GifFrame[];
  selectedIndex: number;
  tempoIndex: number;
  background: BackgroundMode;
  /** おまかせの提案を待っているコマ。待っていなければ null */
  pendingSuggestion: { requestId: number; index: number } | null;
}

type EditorAction =
  | { type: "changeMode"; mode: CreationMode }
  | { type: "addFrame" }
  | { type: "deleteFrame"; index: number }
  | { type: "changeText"; index: number; text: string }
  // ほかの操作も同じ形で足す
```

`switch` の最後で `never` に代入し、操作の処理漏れを型エラーにする。

### 絵文字の型

- 完成した絵文字の型は、今ある `SavedEmoji` だけにする。`types/emoji.ts` に移し、描画・保存・履歴・雨で共用する
- localStorage に保存する形は変えない
- 編集中の状態からの変換は `editor/emoji.ts` に集める。`background` は旧履歴のために省略可のまま残し、新しく作るときは必須にする

```ts
type NewEmoji = SavedEmoji & { background: BackgroundMode };

function toDownloadEmoji(state: EditorState): NewEmoji | null; // null なら保存できない
function toRainEmoji(state: EditorState): NewEmoji | null;     // 空のコマを除く
```

この2つは条件が違うので、1つにまとめない。空のコマがあると保存はできないが、雨は入力済みのコマだけで降らせる。

### 副作用

- reducer は純粋関数に保つ。計測と背景設定の保存は、操作を受けたハンドラーで行う
- ダウンロードは「描画 → 保存 → 計測 → 履歴に追加」の順に `useDownload` で行う
- 共通の描画関数はエラーを報告しない。呼び出し元で1回だけ報告する（二重に送らないため）

### フォルダと依存の向き

`src/editor/` だけを足す。`editor` は React、DOM、localStorage、通信に依存させない。

```text
App / components → hooks → editor / utils → types
```

## 進める順番

App.tsx を続けて触るので、Stacked PR にする。必要なテストは、各 PR の先のコミットで入れる。

| # | ブランチ | 内容 | 先に入れるテスト |
|---|---|---|---|
| 1 | `fix/auto-style-overwrite` | 色・フォントを手で変えたときと、コマを削除したときに提案を中断する | 上の不具合の e2e |
| 2 | `refactor/emoji-model` | 絵文字の型の移動と、変換の集約 | 旧履歴の読み込みと重複判定、入力途中の変換 |
| 3 | `refactor/editor-reducer` | 編集のルールを reducer に集める | 各操作の単体テスト、操作の総当たりテスト |
| 4 | `refactor/emoji-download` | `useDownload` と PNG 描画の共通化 | PNG とコマ送りの計測内容、失敗時に計測も履歴も残さないこと |
| 5 | `refactor/emoji-rain` | ロゴの演出と絵文字の雨 | 5連打、10回目の演出、動きを減らす設定 |

5本で止める。その先は、機能を足すときに実際に困ってから考える。

### 操作の総当たりテスト（3本目）

形式検証の考え方だけを借り、操作の並びをすべて試して、どの順番でも次の条件が守られるかを Vitest で調べる。ライブラリは足さない。「提案を頼む」「提案が届く」も操作に含める。

- コマは常に1〜6個で、コマ送りでは2個以上ある
- 選択位置が、存在しないコマを指さない
- つくり方を往復しても、入力した文字と選んだ動きが消えない
- 提案は、頼んだコマにだけ付く。待つ間に手で選んだ色・フォント・動きを上書きしない

試す長さは、テストが数秒で終わる範囲にする。6コマの上限のように長い操作が要る状態は、そこから始める。見た目、フォント、GIF の描画は対象外で、これまでどおり e2e で見る。

### 壊しやすいところ

- **履歴の重複判定**: `emojiKey` は `JSON.stringify` の結果を比べるので、プロパティの順番を変えただけで別の絵文字になる
- **計測**: 状態の変化を `useEffect` で見て送ると、手の操作とおまかせの適用を区別できなくなる
- **GIF の作り直し**: 描画のたびに新しいオブジェクトを `useMotionPreview` に渡すと、GIF を何度も作り直す
- **フォーカス**: コマ削除後のフォーカス移動と、画面幅を変えたときの入力欄の維持を崩さない。2〜5では DOM の構造を変えない

## 却下した案

| 案 | 却下した理由 |
|---|---|
| Zustand、Redux Toolkit、Context | 状態を使うのは1画面だけで、props の受け渡しも浅い |
| すべての状態を1つの reducer に入れる | タイマーや通信まで混ざり、純粋関数でなくなる |
| 大きな `useEmojiEditor` に移す | 複雑さの置き場所が変わるだけで、単体テストできる範囲が増えない |
| 描画用に新しい `Emoji` 型を作る（Codex の最初の案） | 判別はきれいになるが、`SavedEmoji` は履歴のために消せず、型と変換が1つ増える |
| コマに ID を付ける | 最大6コマ。削除時に提案を中断すれば足りる。無関係なコマの削除でも中断するが、許容する |
| TLA+、Alloy などの形式検証 | 1画面の状態には大げさ。複数の端末での同期などを始めたら検討する |
| fast-check を入れる | 操作の種類が少なく、総当たりで足りる。足りなくなったら検討する |
| `noUncheckedIndexedAccess` を今入れる | 76件の指摘が出る。リファクタリングと混ぜず、あとで検討する |
| 機能別フォルダへの全面移行、Clean Architecture | 今の規模では、ファイルの移動が増える負担のほうが大きい |

## 触らないところ

`textRenderer.ts`、`textCanvasBox.ts`、`useMotionPreview.ts`、`usePreviewCanvas.ts`、`useImageColumnHeight.ts`、`ThemePreview.tsx` のレイアウト、読みのモデル。長さや複雑さに理由があり、役割も分かれている。`gifRenderer.ts` と `motionRenderer.ts` は、型の参照先だけ変える。
