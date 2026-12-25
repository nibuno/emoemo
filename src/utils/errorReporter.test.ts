import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ErrorEvent, EventHint } from "@sentry/react";
import { init } from "@sentry/react";

vi.mock("@sentry/react", () => ({
  init: vi.fn(),
  captureException: vi.fn(),
  dedupeIntegration: vi.fn(() => ({ name: "Dedupe" })),
}));

/** 本体が Sentry に渡した beforeSend を取り出す。 */
async function loadBeforeSend(): Promise<(event: ErrorEvent, hint?: EventHint) => Promise<ErrorEvent | null>> {
  const { initErrorReporter } = await import("./errorReporter");
  initErrorReporter();
  const beforeSend = vi.mocked(init).mock.calls[0]?.[0]?.beforeSend;
  if (!beforeSend) throw new Error("beforeSend が渡されていない");
  return async (event, hint = {}) => await beforeSend(event, hint);
}

/** この実装ファイル自身の URL。dev では配信元が src/ 配下かどうかで残す。 */
const bundle = new URL("./errorReporter.ts", import.meta.url).href;
const srcRoot = new URL("../", bundle).href;
const projectRoot = new URL("../../", bundle).href;
/** 配信元だけが違い、パスは src 配下と同じ URL。 */
const otherOriginSrc = `http://example.com${new URL(srcRoot).pathname}`;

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

beforeEach(() => {
  vi.resetModules();
  vi.mocked(init).mockClear();
  vi.stubEnv("VITE_SENTRY_DSN", "https://examplePublicKey@o0.ingest.sentry.io/0");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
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

  // プライバシーポリシーの「IP アドレスなどを自動で付け足さない設定」を守る。
  // Sentry 11 では、指定を消すと既定で収集する側に倒れる。
  it("IP アドレスや通信の内容を自動で集めない設定で初期化する", async () => {
    const { initErrorReporter } = await import("./errorReporter");
    initErrorReporter();
    expect(vi.mocked(init).mock.calls[0]?.[0]?.dataCollection).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
  });
});

describe("beforeSend", () => {
  it("許可した操作名が付いていないイベントは送らない", async () => {
    const beforeSend = await loadBeforeSend();
    await expect(beforeSend(errorEvent({ tags: {} }))).resolves.toBeNull();
    await expect(beforeSend(errorEvent({ tags: { operation: "unknown.op" } }))).resolves.toBeNull();
  });

  it.each([
    "gif.render",
    "image.render",
    "image.encode",
    "download.png",
    "download.gif",
    "autoStyle",
    "react.render",
  ])("操作名 %s は送る", async (operation) => {
    const beforeSend = await loadBeforeSend();
    const sent = await beforeSend(errorEvent({ tags: { operation } }));
    expect(sent?.tags).toEqual({ operation });
  });

  it("送るイベントは許可した項目だけで組み立てる", async () => {
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (Linux; Android 11; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/92.0.4515.159 Mobile Safari/537.36",
    });
    const beforeSend = await loadBeforeSend();
    const sent = await beforeSend(
      errorEvent({
        // どれも入力やファイル名が入り得るため、送ってはいけない。
        message: "ユーザーが入力した文字",
        extra: { text: "ユーザーが入力した文字" },
        breadcrumbs: [{ message: "ユーザーが入力した文字" }],
        user: { id: "u1" },
        request: { url: "http://localhost:5173/emoemo/?text=ユーザーが入力した文字" },
        server_name: "localhost",
        tags: { operation: "gif.render", text: "ユーザーが入力した文字" },
        exception: {
          values: [{
            type: "TypeError",
            value: "ユーザーが入力した文字",
            stacktrace: {
              frames: [{
                filename: `${srcRoot}utils/gifRenderer.ts`,
                lineno: 1,
                colno: 2,
                context_line: "const text = 'ユーザーが入力した文字'",
                vars: { text: "ユーザーが入力した文字" },
              }],
            },
          }],
        },
      }),
    );
    expect(sent).toEqual({
      type: undefined,
      event_id: "e1",
      timestamp: 1,
      platform: "javascript",
      level: "error",
      environment: "development",
      tags: { operation: "gif.render" },
      contexts: { browser: { name: "Chrome", version: "92" }, os: { name: "Android", version: "11" } },
      debug_meta: undefined,
      exception: {
        values: [{
          type: "TypeError",
          value: "gif.render",
          stacktrace: {
            frames: [{ filename: `${srcRoot}utils/gifRenderer.ts`, lineno: 1, colno: 2 }],
          },
        }],
      },
    });
  });

  it("既知でないエラー名は Error に置き換える", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = await beforeSend(errorEvent({ exception: { values: [{ type: "MyOwnWeirdError", value: "x" }] } }));
    expect(sent?.exception?.values?.[0]?.type).toBe("Error");
  });

  it("既知のエラー名はそのまま残す", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = await beforeSend(errorEvent());
    expect(sent?.exception?.values?.[0]?.type).toBe("TypeError");
  });

  it("スタックのない DOMException は元の例外名を使う", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = await beforeSend(
      errorEvent({ exception: { values: [{ type: "Error", value: "x" }] } }),
      { originalException: new DOMException("中断した", "AbortError") },
    );
    expect(sent?.exception?.values?.[0]?.type).toBe("AbortError");
  });

  async function framesOf(frames: { filename?: string; lineno: number; colno: number }[]) {
    const beforeSend = await loadBeforeSend();
    const sent = await beforeSend(
      errorEvent({ exception: { values: [{ type: "TypeError", value: "x", stacktrace: { frames } }] } }),
    );
    expect(sent).not.toBeNull();
    return sent?.exception?.values?.[0]?.stacktrace?.frames;
  }

  it("開発時は src 配下のソースとアプリ本体のフレームだけを残す", async () => {
    expect(
      await framesOf([
        { filename: `${srcRoot}utils/gifRenderer.ts`, lineno: 1, colno: 2 },
        { filename: `${bundle}?t=123`, lineno: 3, colno: 4 },
        { filename: "chrome-extension://abc/inject.js", lineno: 5, colno: 6 },
        { filename: "https://example.com/other.js", lineno: 7, colno: 8 },
        { filename: undefined, lineno: 9, colno: 10 },
      ]),
    ).toEqual([
      { filename: `${srcRoot}utils/gifRenderer.ts`, lineno: 1, colno: 2 },
      { filename: bundle, lineno: 3, colno: 4 },
    ]);
  });

  it("同じ配信元でも src の外のフレームは残さない", async () => {
    expect(
      await framesOf([
        { filename: `${projectRoot}outside.ts`, lineno: 1, colno: 2 },
        { filename: `${projectRoot}node_modules/react/index.js`, lineno: 3, colno: 4 },
      ]),
    ).toEqual([]);
  });

  it("パスは src 配下でも配信元が違うフレームは残さない", async () => {
    expect(
      await framesOf([
        { filename: `${otherOriginSrc}utils/gifRenderer.ts`, lineno: 1, colno: 2 },
      ]),
    ).toEqual([]);
  });

  it("「..」で src の外を指すフレームは残さない", async () => {
    expect(
      await framesOf([
        { filename: `${srcRoot}../outside.ts`, lineno: 1, colno: 2 },
        { filename: `${srcRoot}utils/../../outside.ts`, lineno: 3, colno: 4 },
      ]),
    ).toEqual([]);
  });

  it("src 配下を指すパスは、正規化した名前で送る", async () => {
    expect(
      await framesOf([{ filename: `${srcRoot}./utils/fileName.ts`, lineno: 1, colno: 2 }]),
    ).toEqual([{ filename: `${srcRoot}utils/fileName.ts`, lineno: 1, colno: 2 }]);
  });

  it("URL として解決できないフレームは、そのフレームだけを落とす", async () => {
    expect(
      await framesOf([
        { filename: `${srcRoot}utils/fileName.ts`, lineno: 1, colno: 2 },
        { filename: "utils/gifRenderer.ts", lineno: 3, colno: 4 },
        { filename: `${srcRoot}App.tsx`, lineno: 5, colno: 6 },
      ]),
    ).toEqual([
      { filename: `${srcRoot}utils/fileName.ts`, lineno: 1, colno: 2 },
      { filename: `${srcRoot}App.tsx`, lineno: 5, colno: 6 },
    ]);
  });

  it("src 配下のソースはどの拡張子でも残す", async () => {
    expect(
      await framesOf([
        { filename: `${srcRoot}App.tsx`, lineno: 1, colno: 2 },
        { filename: `${srcRoot}utils/fileName.ts`, lineno: 3, colno: 4 },
        { filename: `${srcRoot}index.css`, lineno: 5, colno: 6 },
      ]),
    ).toEqual([
      { filename: `${srcRoot}App.tsx`, lineno: 1, colno: 2 },
      { filename: `${srcRoot}utils/fileName.ts`, lineno: 3, colno: 4 },
      { filename: `${srcRoot}index.css`, lineno: 5, colno: 6 },
    ]);
  });

  it("src 配下でもソースの拡張子でないフレームは残さない", async () => {
    expect(
      await framesOf([
        { filename: `${srcRoot}ユーザーが入力した文字.png`, lineno: 1, colno: 2 },
        { filename: `${srcRoot}assets/logo.svg`, lineno: 3, colno: 4 },
        // 配信された JS は dev サーバーの変換後のもので、src のソースではない。
        { filename: `${srcRoot}vendor.js`, lineno: 5, colno: 6 },
        // 拡張子は末尾で見る。途中に .ts があっても残さない。
        { filename: `${srcRoot}ユーザーが入力した文字.ts.png`, lineno: 7, colno: 8 },
      ]),
    ).toEqual([]);
  });

  it("フレーム名の ? と # 以降を落として送る", async () => {
    expect(
      await framesOf([
        { filename: `${srcRoot}App.tsx#ユーザーが入力した文字`, lineno: 1, colno: 2 },
        { filename: `${srcRoot}utils/fileName.ts?t=123`, lineno: 3, colno: 4 },
      ]),
    ).toEqual([
      { filename: `${srcRoot}App.tsx`, lineno: 1, colno: 2 },
      { filename: `${srcRoot}utils/fileName.ts`, lineno: 3, colno: 4 },
    ]);
  });

  it("本番ビルドでは src 配下のフレームを残さず、アプリ本体だけを残す", async () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("PROD", true);
    const beforeSend = await loadBeforeSend();
    const sent = await beforeSend(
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
    );
    expect(sent?.environment).toBe("production");
    expect(sent?.exception?.values?.[0]?.stacktrace?.frames).toEqual([
      { filename: bundle, lineno: 3, colno: 4 },
    ]);
  });

  it("このビルドに対応しない debug_meta は送らず、イベント自体は送る", async () => {
    const beforeSend = await loadBeforeSend();
    const sent = await beforeSend(
      errorEvent({
        debug_meta: {
          images: [
            { type: "sourcemap", code_file: "https://example.com/other.js", debug_id: "11111111-2222-3333-4444-555555555555" },
            { type: "sourcemap", code_file: bundle, debug_id: "not-a-uuid" },
          ],
        },
      }),
    );
    expect(sent).not.toBeNull();
    expect(sent?.debug_meta).toBeUndefined();
  });

  it("このビルドの Debug ID だけを送る", async () => {
    const beforeSend = await loadBeforeSend();
    const debugId = "11111111-2222-3333-4444-555555555555";
    const sent = await beforeSend(
      errorEvent({ debug_meta: { images: [{ type: "sourcemap", code_file: bundle, debug_id: debugId }] } }),
    );
    expect(sent?.debug_meta).toEqual({ images: [{ type: "sourcemap", code_file: bundle, debug_id: debugId }] });
  });
});
