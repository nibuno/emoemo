import { describe, expect, it } from "vitest";
import { safeFileName } from "./fileName";

describe("safeFileName", () => {
  it("入力した文字をそのままファイル名にする", () => {
    expect(safeFileName("えもえも", "png")).toBe("えもえも.png");
  });

  it("拡張子を付け替える", () => {
    expect(safeFileName("えも", "gif")).toBe("えも.gif");
  });

  it("前後の空白を落とす", () => {
    expect(safeFileName("  えも  ", "png")).toBe("えも.png");
  });

  it("改行を _ にする（GIF の複数行入力で起きる）", () => {
    expect(safeFileName("えも\nえも", "gif")).toBe("えも_えも.gif");
  });

  it("ファイル名に使えない文字を _ にする", () => {
    expect(safeFileName('a\\b/c:d*e?f"g<h>i|j', "png")).toBe("a_b_c_d_e_f_g_h_i_j.png");
  });

  it("60 文字で切る", () => {
    const name = safeFileName("あ".repeat(100), "png");
    expect(name).toBe(`${"あ".repeat(60)}.png`);
  });

  it("ちょうど 60 文字は切らない", () => {
    expect(safeFileName("あ".repeat(60), "png")).toBe(`${"あ".repeat(60)}.png`);
  });

  it("空文字のときは emoji にする", () => {
    expect(safeFileName("", "png")).toBe("emoji.png");
  });

  it("空白だけのときも emoji にする", () => {
    expect(safeFileName("   ", "png")).toBe("emoji.png");
  });

  it("空白を落としてから 60 文字で切る", () => {
    // 先に切ると前後の空白が 60 文字に含まれ、1 文字足りなくなる
    const name = safeFileName(` ${"あ".repeat(60)} `, "png");
    expect(name).toBe(`${"あ".repeat(60)}.png`);
  });

  it("禁止文字を置換したうえで 60 文字に収める", () => {
    const name = safeFileName("/".repeat(70), "png");
    expect(name).toBe(`${"_".repeat(60)}.png`);
    expect(name).not.toMatch(/[/]/);
  });
});
