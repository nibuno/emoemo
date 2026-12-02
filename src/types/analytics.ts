import type { BackgroundMode } from "./index";

export interface AnalyticsEventParams {
  page_open: Record<string, never>;
  download_png: { background: BackgroundMode; color_index: number; font_index: number };
  download_gif: { background: BackgroundMode; frame_count: number; frame_delay: number };
  auto_style_used: { color_index: number; font_index: number };
  font_changed: { font_index: number };
}
