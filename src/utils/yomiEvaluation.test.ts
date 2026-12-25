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

/** 一覧を読む。数え間違いを防ぐため、書き方が崩れた行や重複があれば止める */
function readWords(file: string): { text: string; expected: string }[] {
  const lines = readFileSync(`${EVAL_FOLDER}/${file}`, "utf8").replace(/\r?\n$/, "").split(/\r?\n/);
  const seen = new Set<string>();
  return lines.map((line, index) => {
    const place = `${file} の${index + 1}行目「${line}」`;
    const [text, reading, ...rest] = line.split("\t");
    if (!text?.trim() || !reading?.trim() || rest.length > 0) throw new Error(`${place}を「表記 タブ 読み」の形にしてください`);
    if (seen.has(text)) throw new Error(`${place}の表記が重複しています`);
    seen.add(text);
    const expected = toEmojiName(reading);
    if (!expected) throw new Error(`${place}の読みから名前を作れません`);
    return { text, expected };
  });
}

/** モデルの読みと正しい読みを、それぞれ絵文字の名前にして比べる。長音など、名前に出ない違いは間違いに数えない */
function evaluate(file: string): { total: number; mistakes: Mistake[] } {
  const words = readWords(file);
  const mistakes = words.flatMap(({ text, expected }): Mistake[] => {
    const actual = toEmojiName(reader.read(text) ?? "") ?? "";
    return actual === expected ? [] : [{ text, expected, actual }];
  });
  return { total: words.length, mistakes };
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
        `| ${label} | ${text.replaceAll("|", "\\|")} | ${expected} | ${actual || "（読めない）"} |`)),
    "",
  ].join("\n");
}

it("成績表が今のモデルの結果と一致する", async () => {
  await expect(toReport()).toMatchFileSnapshot(`../../${EVAL_FOLDER}/result.md`);
});
