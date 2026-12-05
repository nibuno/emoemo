import { afterEach, describe, expect, it, vi } from "vitest";
import { loadColorScheme, saveColorScheme } from "./colorScheme";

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

describe("loadColorScheme", () => {
  it("保存した配色を読み出す", () => {
    stubStorage();
    saveColorScheme("dark");
    expect(loadColorScheme()).toBe("dark");
  });

  it("まだ選んでいなければ null を返す", () => {
    stubStorage();
    expect(loadColorScheme()).toBeNull();
  });

  it("知らない値が入っていれば null を返す", () => {
    stubStorage({ "emoemo:color-scheme": "sepia" });
    expect(loadColorScheme()).toBeNull();
  });

  it("保存領域を読めない環境では null を返す", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("SecurityError"); },
    });
    expect(loadColorScheme()).toBeNull();
  });
});
