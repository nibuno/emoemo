import { afterEach, expect, it, vi } from "vitest";
import { loadBackground, saveBackground } from "./backgroundPreference";

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(["white", "dark", "transparent"] as const)("背景 %s を従来のキーに保存して読み戻せる", (background) => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  });

  saveBackground(background);

  expect(values.get("emoemo:background")).toBe(background);
  expect(loadBackground()).toBe(background);
});

it.each([null, "blue", "toString"])("保存値が %s なら白を使う", (value) => {
  vi.stubGlobal("localStorage", { getItem: () => value });

  expect(loadBackground()).toBe("white");
});

it("保存領域を読めなくても白で始められる", () => {
  vi.stubGlobal("localStorage", { getItem: () => { throw new Error("SecurityError"); } });

  expect(loadBackground()).toBe("white");
});

it("保存できなくても編集を続けられる", () => {
  vi.stubGlobal("localStorage", { setItem: () => { throw new Error("QuotaExceededError"); } });

  expect(() => saveBackground("dark")).not.toThrow();
});
