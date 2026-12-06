import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchAutoStyle } from "./autoStyle";
import { captureException } from "./errorReporter";
import { COLOR_OPTIONS, FONTS } from "../constants";

// Sentry を実際に読み込まずに、報告されたかどうかだけを見る
vi.mock("./errorReporter", () => ({ captureException: vi.fn() }));

const ENDPOINT = "https://example.test";

function respondWith(body: unknown, status = 200): void {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(body),
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("VITE_AUTO_STYLE_ENDPOINT", ENDPOINT);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.mocked(captureException).mockClear();
});

describe("fetchAutoStyle", () => {
  it("正しい応答を返す", async () => {
    respondWith({ colorIndex: 1, fontIndex: 2 });
    await expect(fetchAutoStyle("えも")).resolves.toEqual({ colorIndex: 1, fontIndex: 2 });
  });

  it("動く文字のときだけ動きを依頼し、既知の動きを受け取る", async () => {
    const style = { colorIndex: 1, fontIndex: 2 };
    respondWith({ ...style, motion: "bow" });
    await expect(fetchAutoStyle("感謝", { includeMotion: true })).resolves.toEqual({ ...style, motion: "bow" });
    await expect(fetchAutoStyle("感謝")).resolves.toEqual(style);
    const bodies = vi.mocked(fetch).mock.calls.map(([, init]) => init?.body);
    expect(bodies).toEqual([JSON.stringify({ text: "感謝", includeMotion: true }), JSON.stringify({ text: "感謝" })]);
  });

  it.each([undefined, "unknown", "constructor"])("未指定・未対応の動き %s は適用しない", async motion => {
    respondWith({ colorIndex: 1, fontIndex: 2, motion });
    await expect(fetchAutoStyle("感謝", { includeMotion: true })).resolves.toEqual({ colorIndex: 1, fontIndex: 2 });
  });

  it("reason が文字列なら受け取る", async () => {
    respondWith({ colorIndex: 0, fontIndex: 0, reason: "元気な感じ" });
    await expect(fetchAutoStyle("えも")).resolves.toEqual({
      colorIndex: 0,
      fontIndex: 0,
      reason: "元気な感じ",
    });
  });

  it("reason が文字列でなければ捨てる", async () => {
    respondWith({ colorIndex: 0, fontIndex: 0, reason: 42 });
    await expect(fetchAutoStyle("えも")).resolves.toEqual({ colorIndex: 0, fontIndex: 0 });
  });

  it("末尾のスラッシュを重ねずに /suggest を叩く", async () => {
    respondWith({ colorIndex: 0, fontIndex: 0 });
    vi.stubEnv("VITE_AUTO_STYLE_ENDPOINT", `${ENDPOINT}/`);
    await fetchAutoStyle("えも");
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(`${ENDPOINT}/suggest`);
  });

  describe("応答の形が不正なとき", () => {
    it("colorIndex が範囲外なら弾く", async () => {
      respondWith({ colorIndex: COLOR_OPTIONS.length, fontIndex: 0 });
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid index in response");
    });

    it("fontIndex が範囲外なら弾く", async () => {
      respondWith({ colorIndex: 0, fontIndex: FONTS.length });
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid index in response");
    });

    it("負の index を弾く", async () => {
      respondWith({ colorIndex: -1, fontIndex: 0 });
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid index in response");
    });

    it("整数でない index を弾く", async () => {
      respondWith({ colorIndex: 1.5, fontIndex: 0 });
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid index in response");
    });

    it("数値でない index を弾く", async () => {
      respondWith({ colorIndex: "1", fontIndex: 0 });
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid index in response");
    });

    it("index が無ければ弾く", async () => {
      respondWith({});
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid index in response");
    });

    it("null を弾く", async () => {
      respondWith(null);
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid response shape");
    });

    it("オブジェクトでない応答を弾く", async () => {
      respondWith("えも");
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid response shape");
    });
  });

  describe("Sentry に報告するかどうか", () => {
    // 無料枠は 5,000 件/月で、使い切るとその月は新しいエラーを受け取れない。
    // 想定内の失敗で枠を食わないことを保証する。
    it.each([408, 429, 504])("%i は想定内なので報告しない", async (status) => {
      respondWith({}, status);
      await expect(fetchAutoStyle("えも")).rejects.toThrow(`AutoStyle endpoint returned ${status}`);
      expect(captureException).not.toHaveBeenCalled();
    });

    it("500 は想定外なので報告する", async () => {
      respondWith({}, 500);
      await expect(fetchAutoStyle("えも")).rejects.toThrow("AutoStyle endpoint returned 500");
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), "autoStyle");
    });

    it("応答の形が不正なときは報告する", async () => {
      respondWith({ colorIndex: 99, fontIndex: 0 });
      await expect(fetchAutoStyle("えも")).rejects.toThrow("Invalid index in response");
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), "autoStyle");
    });

    it("呼び出し側が中断したときは報告しない", async () => {
      // fetch が受け取ったシグナルで中断させる。本体が signal を渡さなくなったら、
      // この fetch は永遠に解決しないのでテストが落ちる。
      vi.stubGlobal(
        "fetch",
        vi.fn((_url: string, init?: RequestInit) =>
          new Promise<never>((_resolve, reject) => {
            const signal = init?.signal;
            if (!signal) return;
            // 中断の理由は DOMException("AbortError")。Error の一種として投げ直す
            const abort = () => {
              const reason: unknown = signal.reason;
              reject(reason instanceof Error ? reason : new Error(String(reason)));
            };
            if (signal.aborted) abort();
            signal.addEventListener("abort", abort);
          }),
        ),
      );
      const controller = new AbortController();
      const pending = fetchAutoStyle("えも", { signal: controller.signal });
      controller.abort();
      await expect(pending).rejects.toThrowError(
        expect.objectContaining({ name: "AbortError" }),
      );
      expect(captureException).not.toHaveBeenCalled();
    });

    it("内部のタイムアウトでも報告しない", async () => {
      // 呼び出し側のシグナルは渡されず、signal?.aborted が false のまま
      // TimeoutError で失敗する経路。AbortSignal.timeout(10s) が実際に発火した状態。
      const timeout = new DOMException("The operation timed out.", "TimeoutError");
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout));
      await expect(fetchAutoStyle("えも")).rejects.toThrowError(
        expect.objectContaining({ name: "TimeoutError" }),
      );
      expect(captureException).not.toHaveBeenCalled();
    });

    it("応答の JSON が壊れていたら報告する", async () => {
      // json() が必ず成功するモックでは通らない経路を、実物の Response で通す
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{", { status: 200 })));
      await expect(fetchAutoStyle("えも")).rejects.toThrow();
      expect(captureException).toHaveBeenCalledWith(expect.any(Error), "autoStyle");
    });
  });

  it("エンドポイントが未設定なら叩かずに失敗する", async () => {
    vi.stubEnv("VITE_AUTO_STYLE_ENDPOINT", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchAutoStyle("えも")).rejects.toThrow("VITE_AUTO_STYLE_ENDPOINT is not set");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
