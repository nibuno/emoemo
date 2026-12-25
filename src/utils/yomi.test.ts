import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { createYomiReader } from "./yomi";

function loadModel(): ArrayBuffer {
  return new Uint8Array(gunzipSync(readFileSync("src/assets/yomi.bin"))).buffer;
}

const reader = createYomiReader(loadModel());

describe("createYomiReader", () => {
  it.each([
    ["漢字をカタカナの読みにする", "確認中", "カクニンチュウ"],
    ["送りがなはそのまま残す", "助かる", "タスかる"],
    ["前後の文字で読み分ける", "大丈夫", "ダイジョウブ"],
    ["助詞の「は」や英字は変えない", "LGTMは最高", "LGTMはサイコウ"],
    ["改行と絵文字は変えない", "確認\n😂最高", "カクニン\n😂サイコウ"],
    ["漢字がなければ何も変えない", "りょうかい OK", "りょうかい OK"],
    ["空の文字列を受け付ける", "", ""],
  ])("%s", (_, text, expected) => {
    expect(reader.read(text)).toBe(expected);
  });

  it("学習していない漢字があれば null を返す", () => {
    expect(reader.read("彁")).toBeNull();
    expect(reader.read("𠮷")).toBeNull();
  });
});
