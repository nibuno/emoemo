import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { toEmojiName } from "./emojiName";
import { createYomiReader } from "./yomi";

const EVAL_FOLDER = "tools/yomi/eval";

/** 「表記 タブ 読み」の一覧。どれも採点用で、学習には使わない */
const WORD_LISTS = [
  { file: "dev.tsv", label: "調整用" },
  { file: "test.tsv", label: "テスト用" },
  { file: "reported.tsv", label: "見つけた間違い" },
] as const;

interface Mistake {
  text: string;
  expected: string;
  actual: string;
}

const reader = createYomiReader(new Uint8Array(gunzipSync(readFileSync("src/assets/yomi.bin"))).buffer);

/** 画面と同じ手順で名前を作り、正しい読みから作った名前と比べる */
function evaluate(file: string): { total: number; mistakes: Mistake[] } {
  const lines = readFileSync(`${EVAL_FOLDER}/${file}`, "utf8").trim().split("\n");
  const mistakes = lines.flatMap((line): Mistake[] => {
    const [text, reading] = line.split("\t");
    const expected = toEmojiName(reading ?? "");
    if (!expected) throw new Error(`${file} の「${line}」に読みがありません`);
    const actual = toEmojiName(reader.read(text) ?? "") ?? "";
    return actual === expected ? [] : [{ text, expected, actual }];
  });
  return { total: lines.length, mistakes };
}

function toReport(): string {
  const results = WORD_LISTS.map(({ file, label }) => ({ file, label, ...evaluate(file) }));
  return [
    "# 読みモデルの成績表",
    "",
    "`npm test` が作るファイル。手で編集しない。見方と更新のしかたは [README.md](../README.md#成績表) を参照。",
    "",
    "| 言葉の一覧 | 正解 | 正解率 |",
    "| --- | --- | --- |",
    ...results.map(({ file, label, total, mistakes }) => {
      const correct = total - mistakes.length;
      return `| ${label}（${file}） | ${correct} / ${total} | ${(100 * correct / total).toFixed(1)}% |`;
    }),
    "",
    "## 間違えた言葉",
    "",
    "| 言葉の一覧 | 言葉 | 正しい名前 | モデルの名前 |",
    "| --- | --- | --- | --- |",
    ...results.flatMap(({ label, mistakes }) =>
      mistakes.map(({ text, expected, actual }) =>
        `| ${label} | ${text} | ${expected} | ${actual || "（読めない）"} |`)),
    "",
  ].join("\n");
}

it("成績表が今のモデルの結果と一致する", async () => {
  await expect(toReport()).toMatchFileSnapshot(`../../${EVAL_FOLDER}/result.md`);
});

it("絵文字によく使う言葉の9割以上を正しく読む", () => {
  const { total, mistakes } = evaluate("dev.tsv");
  expect((total - mistakes.length) / total).toBeGreaterThan(0.9);
});
