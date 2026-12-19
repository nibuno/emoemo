import { describe, expect, it } from "vitest";
import { toEmojiName } from "./emojiName";

describe("toEmojiName", () => {
  it.each([
    ["ひらがなをローマ字にする", "ありがとう", "arigatou"],
    ["カタカナもローマ字にする", "ナイス", "naisu"],
    ["拗音を1音として読む", "りょうかい", "ryoukai"],
    ["し・ち・つ・ふ・じはヘボン式で書く", "しちつふじ", "shichitsufuji"],
    ["促音は次の子音を重ねる", "やった", "yatta"],
    ["ち行の促音は tch にする", "まっちゃ", "matcha"],
    ["語末の促音は落とす", "あっ", "a"],
    ["長音は落とす", "ラーメン", "ramen"],
    ["外来語の音を読む", "ファイト", "faito"],
    ["英字は小文字にする", "LGTM", "lgtm"],
    ["全角の英数字は半角にする", "ＯＫ１", "ok1"],
    ["半角カナも読む", "ｵｯｹｰ", "okke"],
    ["かなと英数字が混ざっても読む", "PRみて", "prmite"],
  ])("%s", (_, text, expected) => {
    expect(toEmojiName(text)).toBe(expected);
  });

  it("空白と改行を _ にする", () => {
    expect(toEmojiName("good job\nえも")).toBe("good_job_emo");
  });

  it("記号を _ にし、続いたら1つにまとめる", () => {
    expect(toEmojiName("すごい！！？いい")).toBe("sugoi_ii");
  });

  it("前後の記号は落とす", () => {
    expect(toEmojiName("「おつかれ」")).toBe("otsukare");
  });

  it("- と _ は残す", () => {
    expect(toEmojiName("a-b_c")).toBe("a-b_c");
  });

  it("漢字があれば null を返す", () => {
    expect(toEmojiName("確認中")).toBeNull();
    expect(toEmojiName("おつ様")).toBeNull();
  });

  it("名前にできる文字が残らなければ null を返す", () => {
    expect(toEmojiName("")).toBeNull();
    expect(toEmojiName("！？")).toBeNull();
    expect(toEmojiName("ー")).toBeNull();
  });

  it("60 文字で切り、末尾の区切りは落とす", () => {
    expect(toEmojiName("a".repeat(59) + " b")).toBe("a".repeat(59));
    expect(toEmojiName("a".repeat(100))).toBe("a".repeat(60));
  });
});
