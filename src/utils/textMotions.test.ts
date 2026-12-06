import { describe, expect, it } from "vitest";
import { TEXT_PADDING } from "./textRenderer";
import { isMotionEffect, layoutMotion, MOTION_PRESETS } from "./textMotions";

describe("動く文字の配置", () => {
  for (const motion of Object.keys(MOTION_PRESETS).filter(isMotionEffect)) {
    it(`${motion} の全コマで文字の四隅が画面に収まる`, () => {
      const poses = layoutMotion(motion);
      expect(poses[0].width).toBeGreaterThanOrEqual(0.9);
      expect(poses[0].height).toBe(poses[0].width);
      for (const pose of poses) {
        for (const dx of [-pose.width / 2, pose.width / 2]) {
          for (const dy of [-pose.height / 2, pose.height / 2]) {
            const x = pose.x + dx * Math.cos(pose.rotation) - dy * Math.sin(pose.rotation);
            const y = pose.y + dx * Math.sin(pose.rotation) + dy * Math.cos(pose.rotation);
            expect(Math.min(x, y)).toBeGreaterThanOrEqual(-1e-10);
            expect(Math.max(x, y)).toBeLessThanOrEqual(1 + 1e-10);
            const inkX = pose.x + (x - pose.x) * (1 - 2 * TEXT_PADDING);
            const inkY = pose.y + (y - pose.y) * (1 - 2 * TEXT_PADDING);
            expect(Math.min(inkX, inkY)).toBeGreaterThanOrEqual(TEXT_PADDING - 1e-10);
            expect(Math.max(inkX, inkY)).toBeLessThanOrEqual(1 - TEXT_PADDING + 1e-10);
          }
        }
      }
    });
  }
});
