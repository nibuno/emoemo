import { captureException as captureSentryException, init } from "@sentry/react";

const operations = [
  "gif.render", "image.render", "image.encode",
  "download.png", "download.gif", "autoStyle", "react.render",
] as const;
type Operation = typeof operations[number];

const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
const environment = import.meta.env.PROD ? "production" : "development";

export function initErrorReporter(): void {
  if (!dsn) return;

  // 本番は Vite のアプリ本体、開発時は src 配下の既知のファイルだけをスタックに残す。
  const bundle = import.meta.url.split(/[?#]/)[0];
  const sourceFiles = new Set([bundle]);
  if (import.meta.env.DEV) {
    for (const path of Object.keys(import.meta.glob("../**/*.{ts,tsx}"))) {
      sourceFiles.add(new URL(path, bundle).href);
    }
  }

  init({
    dsn,
    environment,
    tracesSampleRate: 0,
    sendDefaultPii: false,
    defaultIntegrations: false,
    sendClientReports: false,
    beforeSend(event) {
      // 任意のエラー文、extra、パンくずには入力やファイル名が入り得る。
      // 送信するイベントを許可した項目だけで組み立てる。
      const operation = operations.find((name) => name === event.tags?.operation);
      if (!operation) return null;
      const frames = event.exception?.values?.[0]?.stacktrace?.frames ?? [];
      return {
        type: undefined,
        event_id: event.event_id,
        timestamp: event.timestamp,
        platform: "javascript",
        level: "error",
        environment,
        tags: { operation },
        exception: {
          values: [{
            type: "Error",
            value: operation,
            stacktrace: {
              frames: frames.flatMap(({ filename, lineno, colno }) => {
                const file = filename?.split(/[?#]/)[0];
                return file && sourceFiles.has(file) ? [{ filename: file, lineno, colno }] : [];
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
