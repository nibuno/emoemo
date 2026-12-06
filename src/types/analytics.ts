import type { BackgroundMode } from "./index";
import type { MotionEffect } from "../utils/textMotions";

export interface AnalyticsEventParams {
  page_open: Record<string, never>;
  motion_open: Record<string, never>;
  download_motion_gif: { background: BackgroundMode; motion: MotionEffect };
  download_png: { background: BackgroundMode; color_index: number; font_index: number };
  download_gif: { background: BackgroundMode; frame_count: number; frame_delay: number };
  auto_style_used: { color_index: number; font_index: number; motion_applied?: true };
  font_changed: { font_index: number };
}
