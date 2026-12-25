import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createYomiReader } from "./yomi";

function loadModel(): ArrayBuffer {
  return new Uint8Array(gunzipSync(readFileSync("src/assets/yomi.bin"))).buffer;
}

function toKatakana(text: string): string {
  return text.replace(/[ぁ-ゖ]/g, (char) => String.fromCharCode(char.charCodeAt(0) + 0x60));
}

/** tools/yomi/eval にある「表記 タブ 読み」の一覧で、読みが完全に一致した割合 */
function accuracy(file: string): number {
  const cases = readFileSync(`tools/yomi/eval/${file}`, "utf8").trim().split(/\r?\n/).map((line) => line.split("\t"));
  const correct = cases.filter(([text, reading]) => toKatakana(reader.read(text) ?? "") === toKatakana(reading));
  return correct.length / cases.length;
}

const reader = createYomiReader(loadModel());

describe("createYomiReader", () => {
  it("絵文字によく使う言葉の9割以上を正しく読む", () => {
    expect(accuracy("dev.tsv")).toBeGreaterThan(0.9);
  });

  it.each([
    ["漢字をカタカナの読みにする", "確認中", "カクニンチュウ"],
    ["送りがなはそのまま残す", "助かる", "タスかる"],
    ["前後の文字で読み分ける", "大丈夫", "ダイジョウブ"],
    ["助詞の「は」や英字は変えない", "LGTMは最高", "LGTMはサイコウ"],
    ["改行と絵文字は変えない", "確認\n😂最高", "カクニン\n😂サイコウ"],
    ["漢字がなければ何も変えない", "りょうかい OK", "りょうかい OK"],
    ["空の文字列を受け付ける", "", ""],
    ["モデルが間違える単語は例外辞書で読む", "済", "スミ"],
    ["候補ごとの重みを使って読みを選ぶ", "大草原", "ダイソウゲン"],
    ["例外の単語に送りがなが続けば使わない", "大好き", "ダイスき"],
    ["送りがながカタカナでも同じように扱う", "大好キ", "ダイスキ"],
    ["1文字の例外でも、送りがながカタカナなら使わない", "嬉シイ", "ウレシイ"],
    ["例外の単語に助詞が続いても使う", "生憎の雨", "アイニクのアメ"],
    ["2文字以上の助詞が続いても使う", "月末まで", "ゲツマツまで"],
    ["助詞が読みの終わりと同じ文字でも使う", "家出で", "イエデで"],
    ["例外の単語にカタカナの言葉が続いても使う", "出汁パック", "ダシパック"],
    ["読みの候補がない漢字は、1文字でも例外辞書で読む", "筍ご飯", "タケノコごハン"],
    ["「々」で終わる例外は前後に文字があっても使う", "気分上々だった", "キブンジョウジョウだった"],
    ["モデルに読みの候補がない漢字は例外辞書で読む", "元気溌溂", "ゲンキハツラツ"],
    ["ほかの単語にまたがる例外は使わない", "先生も", "センセイも"],
    ["長い単語の一部にあたる例外は使わない", "休日出勤", "キュウジツシュッキン"],
    ["絵文字の漢字も読む", "㊗️", "シュク"],
    ["異体字セレクタは読みに影響しない", "葛\u{e0100}飾", "カツシカ"],
  ])("%s", (_, text, expected) => {
    expect(reader.read(text)).toBe(expected);
  });

  it("学習していない漢字があれば null を返す", () => {
    expect(reader.read("彁")).toBeNull();
    expect(reader.read("𠮷")).toBeNull();
  });
});
