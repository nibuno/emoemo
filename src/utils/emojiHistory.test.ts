import { afterEach, describe, expect, it, vi } from "vitest";
import { addEmojiToHistory, emojiKey, loadEmojiHistory } from "./emojiHistory";
import type { SavedEmoji } from "../types/emojiRain";

const frame = { text: "えも", fontFamily: "'Noto Sans JP'", textColor: "#000000" };
const image: SavedEmoji = { kind: "image", frame, background: "white" };
const darkImage: SavedEmoji = { ...image, background: "dark" };
const motion: SavedEmoji = { kind: "bounce", frame, background: "transparent" };
const sequence: SavedEmoji = {
  kind: "gif",
  frames: [frame, { text: "えも！", fontFamily: "'Noto Serif JP'", textColor: "#EF4444" }],
  frameDelay: 450,
  background: "white",
};
const oldHistory = `[{"kind":"image","frame":{"text":"えも","fontFamily":"'Noto Sans JP'","textColor":"#000000"}}]`;

function stubStorage(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadEmojiHistory", () => {
  it("背景の記録がない旧履歴をそのまま読み込む", () => {
    stubStorage({ "emoemo:emoji-history": oldHistory });

    const history = loadEmojiHistory();

    expect(history).toEqual([{ kind: "image", frame }]);
  });

  it.each([
    ["未知の種類", { kind: "unknown", frame }],
    ["未知の背景", { ...image, background: "blue" }],
    ["文字色のない画像", { kind: "image", frame: { text: "えも", fontFamily: "'Noto Sans JP'" } }],
    ["1コマだけのコマ送り", { ...sequence, frames: [frame] }],
    ["壊れたコマを含むコマ送り", { ...sequence, frames: [frame, null] }],
    ["表示時間が文字列のコマ送り", { ...sequence, frameDelay: "450" }],
  ])("%sだけを読み飛ばし、前後の履歴を残す", (_, invalid) => {
    stubStorage({ "emoemo:emoji-history": JSON.stringify([image, invalid, motion]) });

    const history = loadEmojiHistory();

    expect(history).toEqual([image, motion]);
  });

  it.each([
    ["壊れた JSON", '[{"kind":'],
    ["配列でない値", '{"kind":"image"}'],
  ])("%sなら空の履歴を返す", (_, raw) => {
    stubStorage({ "emoemo:emoji-history": raw });

    const history = loadEmojiHistory();

    expect(history).toEqual([]);
  });

  it("保存領域を読めないときは空の履歴を返す", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("SecurityError"); },
    });

    const history = loadEmojiHistory();

    expect(history).toEqual([]);
  });
});

describe("addEmojiToHistory", () => {
  it.each([
    ["動く文字", motion],
    ["コマ送り", sequence],
  ] as const)("%sの設定を保存して読み戻せる", (_, emoji) => {
    stubStorage();

    addEmojiToHistory(emoji);

    expect(loadEmojiHistory()).toEqual([emoji]);
  });

  it("新しく追加した順に並ぶ", () => {
    stubStorage();

    addEmojiToHistory(image);
    addEmojiToHistory(motion);
    addEmojiToHistory(sequence);

    expect(loadEmojiHistory()).toEqual([sequence, motion, image]);
  });

  it("同じ絵文字をもう一度追加すると、重複せず先頭に移る", () => {
    stubStorage();
    addEmojiToHistory(image);
    addEmojiToHistory(darkImage);
    addEmojiToHistory(motion);

    addEmojiToHistory(image);

    expect(loadEmojiHistory()).toEqual([image, motion, darkImage]);
  });

  it("背景の記録がない旧履歴と同じ絵文字を白背景で追加すると、重複せず先頭に移る", () => {
    stubStorage({ "emoemo:emoji-history": oldHistory });
    addEmojiToHistory(darkImage);

    addEmojiToHistory(image);

    expect(loadEmojiHistory()).toEqual([image, darkImage]);
  });

  it("31件目を追加すると最も古い1件が消え、新しい30件が残る", () => {
    stubStorage();
    for (let i = 1; i <= 30; i++) {
      addEmojiToHistory({ ...image, frame: { ...frame, text: String(i) } });
    }

    addEmojiToHistory({ ...image, frame: { ...frame, text: "31" } });

    const history = loadEmojiHistory();
    expect(history).toHaveLength(30);
    expect(history[0]).toEqual({ ...image, frame: { ...frame, text: "31" } });
    expect(history[29]).toEqual({ ...image, frame: { ...frame, text: "2" } });
  });

  it("保存領域に書き込めなくても例外を出さない", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => { throw new Error("QuotaExceededError"); },
    });

    const save = () => addEmojiToHistory(image);

    expect(save).not.toThrow();
  });
});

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
