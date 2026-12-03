import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173/emoemo/";

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure" },
  webServer: {
    // GitHub Pages に配信するのと同じビルド成果物を検証する。
    // dev サーバーだと、ビルド後にだけ出る不具合（アセットパス・本番の env）を通してしまう。
    command: "npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL,
    // 既に起動しているサーバーを使い回すと、古いビルドを検証してしまうので毎回建て直す。
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
