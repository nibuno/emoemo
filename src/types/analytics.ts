import type { BackgroundMode } from "./index";

export interface AnalyticsEventParams {
  download_png: { background: BackgroundMode };
  download_gif: { frame_count: number; frame_delay: number };
  auto_style_used: { font_index: number; color_index: number };
  font_changed: { font_index: number };
}

declare global {
  interface Window {
    gtag?: <Name extends keyof AnalyticsEventParams>(
      command: "event",
      name: Name,
      params: AnalyticsEventParams[Name],
    ) => void;
  }
}
