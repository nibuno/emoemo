import { describe, expect, it } from "vitest";
import { emojiKey } from "./emojiHistory";
import type { SavedEmoji } from "../types/emojiRain";

const frame = { text: "えも", fontFamily: "'Noto Sans JP'", textColor: "#000000" };
const image: SavedEmoji = { kind: "image", frame, background: "white" };

describe("emojiKey", () => {
  it("同じ内容なら同じ鍵になる", () => {
    expect(emojiKey(image)).toBe(emojiKey({ kind: "image", frame: { ...frame }, background: "white" }));
  });

  it("文字が違えば別の鍵になる", () => {
    expect(emojiKey(image)).not.toBe(
      emojiKey({ kind: "image", frame: { ...frame, text: "えもえも" }, background: "white" }),
    );
  });

  it("背景が違えば別の鍵になる", () => {
    expect(emojiKey(image)).not.toBe(emojiKey({ ...image, background: "dark" }));
  });

  it("背景の記録がない旧履歴は白として扱う", () => {
    expect(emojiKey({ kind: "image", frame })).toBe(emojiKey(image));
  });

  it("PNG と GIF は別の鍵になる", () => {
    expect(emojiKey(image)).not.toBe(
      emojiKey({ kind: "gif", frames: [frame], frameDelay: 200, background: "white" }),
    );
  });
});
