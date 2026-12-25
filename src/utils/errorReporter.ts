import { captureException as captureSentryException, dedupeIntegration, init } from "@sentry/react";
import { describeBrowser } from "./browserInfo";

const operations = [
  "gif.render", "image.render", "image.encode",
  "download.png", "download.gif", "autoStyle", "react.render",
] as const;
type Operation = typeof operations[number];

// Sentry の type は書き換え可能な Error.name に由来するため、既知の名前だけを送る。
const reportableErrorTypes = new Set([
  "AggregateError", "EvalError", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError",
  "DOMException", "AbortError", "DataError", "EncodingError", "IndexSizeError", "InvalidStateError",
  "NetworkError", "NotAllowedError", "NotFoundError", "NotReadableError", "NotSupportedError",
  "OperationError", "QuotaExceededError", "SecurityError", "TimeoutError",
]);

// 開発時に dev サーバーが配信するソースの拡張子。実在のファイル一覧とは
// 照合しないので、配信元のパスに加えてここで絞る。
const devSourceExtensions = [".ts", ".tsx", ".css"];

const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
const environment = import.meta.env.PROD ? "production" : "development";

export function initErrorReporter(): void {
  if (!dsn) return;

  // 本番は Vite のアプリ本体、開発時は dev サーバーが配信する src 配下の
  // ソースだけをスタックに残す。
  const bundle = import.meta.url.split(/[?#]/)[0];
  const devSourceRoot = import.meta.env.DEV ? new URL("../", bundle).href : null;
  // 文字列のまま前方一致を見ると、".." を含むパスが src の外を指していても通る。
  // URL として解決し、正規化したあとの文字列で判定し、それを送る。
  const devSourceUrl = (file: string): string | null => {
    if (devSourceRoot === null) return null;
    let resolved: string;
    try {
      resolved = new URL(file).href;
    } catch {
      return null;
    }
    if (!resolved.startsWith(devSourceRoot)) return null;
    return devSourceExtensions.some((extension) => resolved.endsWith(extension)) ? resolved : null;
  };

  init({
    dsn,
    environment,
    tracesSampleRate: 0,
    // Sentry 11 は指定しない項目を既定で収集するため、ブラウザで集め得るものを明示的に止める。
    // userInfo を切ると、Sentry 側で接続元の IP アドレスを利用者情報として補うことも止まる。
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    defaultIntegrations: false,
    // 同じエラーが連続しても1件にまとめる。無料枠は5,000件/月で、
    // 枠を使い切るとその月は新しいエラーを受け取れなくなるため。
    integrations: [dedupeIntegration()],
    sendClientReports: false,
    beforeSend(event, hint) {
      // 任意のエラー文、extra、パンくずには入力やファイル名が入り得る。
      // 送信するイベントを許可した項目だけで組み立てる。
      const operation = operations.find((name) => name === event.tags?.operation);
      if (!operation) return null;
      const thrown = event.exception?.values?.[0];
      // スタックのない DOMException は SDK が Error に変換するため、元の例外名を使う。
      const errorType = hint.originalException instanceof DOMException ? hint.originalException.name : thrown?.type;
      const frames = thrown?.stacktrace?.frames ?? [];
      // ソースマップの照合には、このビルドの JS に対応する Debug ID だけを渡す。
      const image = event.debug_meta?.images?.find(({ type, code_file, debug_id }) =>
        type === "sourcemap" && code_file === bundle &&
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(debug_id)
      );
      return {
        type: undefined,
        event_id: event.event_id,
        timestamp: event.timestamp,
        platform: "javascript",
        level: "error",
        environment,
        tags: { operation },
        // 特定のブラウザだけで起きる不具合を見分けるため、名前とメジャーバージョンだけを送る。
        contexts: { ...describeBrowser(navigator.userAgent) },
        debug_meta: image && { images: [{ type: "sourcemap", code_file: bundle, debug_id: image.debug_id }] },
        exception: {
          values: [{
            type: errorType && reportableErrorTypes.has(errorType) ? errorType : "Error",
            value: operation,
            stacktrace: {
              frames: frames.flatMap(({ filename, lineno, colno }) => {
                const file = filename?.split(/[?#]/)[0];
                if (!file) return [];
                if (file === bundle) return [{ filename: file, lineno, colno }];
                const source = devSourceUrl(file);
                return source === null ? [] : [{ filename: source, lineno, colno }];
              }),
            },
          }],
        },
      };
    },
  });
}

export function captureException(error: unknown, operation: Operation): void {
  if (dsn) captureSentryException(error, { tags: { operation } });
}
