import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ErrorEvent, EventHint } from "@sentry/react";
import { init } from "@sentry/react";

vi.mock("@sentry/react", () => ({
  init: vi.fn(),
  captureException: vi.fn(),
  dedupeIntegration: vi.fn(() => ({ name: "Dedupe" })),
}));

/** 本体が Sentry に渡した beforeSend を取り出す。 */
async function loadBeforeSend(): Promise<(event: ErrorEvent, hint: EventHint) => ErrorEvent | null> {
  const { initErrorReporter } = await import("./errorReporter");
  initErrorReporter();
  const options = vi.mocked(init).mock.calls[0]?.[0];
  const beforeSend = options?.beforeSend;
  if (!beforeSend) throw new Error("beforeSend が渡されていない");
  return (event, hint) => {
    const result = beforeSend(event, hint);
    if (result !== null && "then" in result) throw new Error("beforeSend は同期で返るはず");
    return result;
  };
}

function errorEvent(overrides: Partial<ErrorEvent> = {}): ErrorEvent {
  return {
    type: undefined,
    event_id: "e1",
    timestamp: 1,
    tags: { operation: "gif.render" },
    exception: { values: [{ type: "TypeError", value: "入力した文字が入り得る文" }] },
    ...overrides,
  };
}

/** この実装ファイル自身の URL。dev では配信元が src/ 配下かどうかで残す。 */
const bundle = new URL("./errorReporter.ts", import.meta.url).href;
const srcRoot = new URL("../", bundle).href;

beforeEach(() => {
  vi.resetModules();
  vi.mocked(init).mockClear();
  vi.stubEnv("VITE_SENTRY_DSN", "https://examplePublicKey@o0.ingest.sentry.io/0");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("initErrorReporter", () => {
  it("DSN がなければ Sentry を初期化しない", async () => {
    vi.stubEnv("VITE_SENTRY_DSN", "");
    const { initErrorReporter } = await import("./errorReporter");
    initErrorReporter();
    expect(init).not.toHaveBeenCalled();
  });

  it("DSN の前後の空白を落として初期化する", async () => {
    vi.stubEnv("VITE_SENTRY_DSN", "  https://examplePublicKey@o0.ingest.sentry.io/0  ");
    const { initErrorReporter } = await import("./errorReporter");
    initErrorReporter();
    expect(vi.mocked(init).mock.calls[0]?.[0]?.dsn).toBe("https://examplePublicKey@o0.ingest.sentry.io/0");
  });
});

describe("beforeSend", () => {
  it("許可した操作名が付いていないイベントは送らない", async () => {
    const beforeSend = await loadBeforeSend();
    expect(beforeSend(errorEvent({ tags: {} }), {})).toBeNull();
    expect(beforeSend(errorEvent({ tags: { operation: "unknown.op" } }), {})).toBeNull();
  });

  it("エラー文・extra・パンくずを送らず、操作名だけを値にする", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = beforeSend(
      errorEvent({
        message: "ユーザーが入力した文字",
        extra: { text: "ユーザーが入力した文字" },
        breadcrumbs: [{ message: "ユーザーが入力した文字" }],
        user: { id: "u1" },
      }),
      {},
    );
    expect(sent).not.toBeNull();
    expect(sent?.message).toBeUndefined();
    expect(sent?.extra).toBeUndefined();
    expect(sent?.breadcrumbs).toBeUndefined();
    expect(sent?.user).toBeUndefined();
    expect(sent?.exception?.values?.[0]?.value).toBe("gif.render");
  });

  it("既知でないエラー名は Error に置き換える", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = beforeSend(
      errorEvent({ exception: { values: [{ type: "MyOwnWeirdError", value: "x" }] } }),
      {},
    );
    expect(sent?.exception?.values?.[0]?.type).toBe("Error");
  });

  it("既知のエラー名はそのまま残す", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = beforeSend(errorEvent(), {});
    expect(sent?.exception?.values?.[0]?.type).toBe("TypeError");
  });

  it("スタックのない DOMException は元の例外名を使う", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = beforeSend(
      errorEvent({ exception: { values: [{ type: "Error", value: "x" }] } }),
      { originalException: new DOMException("中断した", "AbortError") },
    );
    expect(sent?.exception?.values?.[0]?.type).toBe("AbortError");
  });

  it("src 配下とアプリ本体のフレームだけを残す", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = beforeSend(
      errorEvent({
        exception: {
          values: [{
            type: "TypeError",
            value: "x",
            stacktrace: {
              frames: [
                { filename: `${srcRoot}utils/gifRenderer.ts`, lineno: 1, colno: 2 },
                { filename: `${bundle}?t=123`, lineno: 3, colno: 4 },
                { filename: "chrome-extension://abc/inject.js", lineno: 5, colno: 6 },
                { filename: "https://example.com/other.js", lineno: 7, colno: 8 },
                { filename: undefined, lineno: 9, colno: 10 },
              ],
            },
          }],
        },
      }),
      {},
    );
    expect(sent?.exception?.values?.[0]?.stacktrace?.frames).toEqual([
      { filename: `${srcRoot}utils/gifRenderer.ts`, lineno: 1, colno: 2 },
      { filename: bundle, lineno: 3, colno: 4 },
    ]);
  });

  it("本番ビルドでは src 配下のフレームを残さず、アプリ本体だけを残す", async () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("PROD", true);
    const beforeSend = await loadBeforeSend();
    const sent = beforeSend(
      errorEvent({
        exception: {
          values: [{
            type: "TypeError",
            value: "x",
            stacktrace: {
              frames: [
                { filename: `${srcRoot}utils/gifRenderer.ts`, lineno: 1, colno: 2 },
                { filename: bundle, lineno: 3, colno: 4 },
              ],
            },
          }],
        },
      }),
      {},
    );
    expect(sent?.environment).toBe("production");
    expect(sent?.exception?.values?.[0]?.stacktrace?.frames).toEqual([
      { filename: bundle, lineno: 3, colno: 4 },
    ]);
  });

  it("このビルドに対応しない debug_meta は送らない", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = beforeSend(
      errorEvent({
        debug_meta: {
          images: [
            { type: "sourcemap", code_file: "https://example.com/other.js", debug_id: "11111111-2222-3333-4444-555555555555" },
            { type: "sourcemap", code_file: bundle, debug_id: "not-a-uuid" },
          ],
        },
      }),
      {},
    );
    expect(sent?.debug_meta).toBeUndefined();
  });

  it("このビルドの Debug ID だけを送る", async () => {
    const beforeSend = await loadBeforeSend();
    const debugId = "11111111-2222-3333-4444-555555555555";
    const sent = beforeSend(
      errorEvent({ debug_meta: { images: [{ type: "sourcemap", code_file: bundle, debug_id: debugId }] } }),
      {},
    );
    expect(sent?.debug_meta).toEqual({ images: [{ type: "sourcemap", code_file: bundle, debug_id: debugId }] });
  });
});
