import { TEXT_PADDING } from "./textRenderer";

// 移動量は絵文字の一辺に対する割合。縦の変形は足元を固定し、回転は文字の中心を軸にする。
interface Pose {
  lift?: number;
  shift?: number;
  stretch?: number;
  scale?: number;
  angle?: number;
  delay?: number;
}

interface MotionPreset {
  example: string;
  delay: number;
  poses: readonly Pose[];
}

export type MotionEffect = "bounce" | "shake" | "bow" | "peek" | "impact" | "spin" | "glide" | "sleep";

export const MOTION_PRESETS: Record<MotionEffect, MotionPreset> = {
  bounce: {
    example: "やった",
    delay: 80,
    poses: [
      {}, { stretch: 0.90 }, { lift: 0.06, stretch: 1.02 }, { lift: 0.10 },
      { lift: 0.08 }, { lift: 0.045, stretch: 1.02 }, { stretch: 0.88 },
      { lift: 0.045, stretch: 1.01 }, { lift: 0.075 }, { lift: 0.045 },
      { stretch: 0.95 }, { delay: 480 },
    ],
  },
  shake: {
    example: "いや\nいや",
    delay: 70,
    poses: [
      {}, { shift: -0.055, angle: -7 }, {}, { shift: 0.055, angle: 7 },
      {}, { shift: -0.045, angle: -5 }, {}, { shift: 0.035, angle: 4 },
      { delay: 540 },
    ],
  },
  bow: {
    example: "感謝",
    delay: 100,
    poses: [
      {}, { stretch: 0.93 }, { stretch: 0.78 }, { stretch: 0.61 },
      { stretch: 0.52, delay: 330 }, { stretch: 0.61 }, { stretch: 0.78 },
      { stretch: 0.93 }, { delay: 580 },
    ],
  },
  peek: {
    example: "見てる",
    delay: 70,
    // 全文を長く見せ、右端で一度引っ込む仕草をしてから中央へ戻る。
    poses: [
      { delay: 850 }, { shift: 0.18 }, { shift: 0.40 },
      { shift: 0.30 }, { shift: 0.18, angle: -7, delay: 150 },
      { shift: 0.36 }, { shift: 0.24 }, { shift: 0.12 }, { shift: 0.04 },
    ],
  },
  impact: {
    example: "優勝",
    delay: 60,
    // 中央で一気に拡大し、反動が収まった大きさで読ませる。
    poses: [
      { scale: 0.95, delay: 650 }, { scale: 0.68 }, { scale: 0.45, delay: 130 },
      { scale: 0.84 }, { scale: 1, delay: 110 }, { scale: 0.90 },
    ],
  },
  spin: {
    example: "お見事",
    delay: 70,
    poses: [
      { delay: 620 }, { angle: -12, scale: 0.9 }, { angle: 25, scale: 0.86 },
      { angle: 80, scale: 0.82 }, { angle: 145, scale: 0.82 }, { angle: 215, scale: 0.82 },
      { angle: 275, scale: 0.82 }, { angle: 330, scale: 0.86 }, { angle: 352, scale: 0.95 },
    ],
  },
  glide: {
    example: "お先に",
    delay: 100,
    poses: [
      { delay: 780 }, { shift: -0.04 }, { shift: -0.12 },
      { shift: -0.22 }, { shift: -0.33 },
      { shift: -0.43 }, { shift: -0.5, scale: 0, delay: 120 },
    ],
  },
  sleep: {
    example: "すやぁ",
    delay: 180,
    poses: [
      { delay: 420 }, { angle: 4, stretch: 0.98 }, { angle: 10, stretch: 0.92 },
      { angle: 16, stretch: 0.86, delay: 480 }, { angle: 14, stretch: 0.88 },
      { angle: 9, stretch: 0.93 }, { angle: 3, stretch: 0.98 },
    ],
  },
};

export function isMotionEffect(value: unknown): value is MotionEffect {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MOTION_PRESETS, value);
}

/** 中心座標と描画寸法は、出力画像の一辺を 1 とする。GIF とプレビューで共用する。 */
export function layoutMotion(motion: MotionEffect) {
  const preset = MOTION_PRESETS[motion];
  const restingSize = 1 - Math.max(0, ...preset.poses.map(pose => pose.lift ?? 0));
  return preset.poses.map(pose => {
    const height = restingSize * (pose.stretch ?? 1);
    const rotation = (pose.angle ?? 0) * Math.PI / 180;
    const cos = Math.abs(Math.cos(rotation));
    const sin = Math.abs(Math.sin(rotation));
    const shift = pose.shift ?? 0;
    // 回転後の外接矩形が収まる最大倍率。移動方向には左右の余地を残す。
    const rotatedWidth = restingSize * cos + height * sin;
    const rotatedHeight = restingSize * sin + height * cos;
    const scale = Math.min(pose.scale ?? 1, (1 - 2 * Math.abs(shift)) / rotatedWidth, 1 / rotatedHeight);
    const halfHeight = rotatedHeight * scale / 2;
    const desiredY = 1 - (pose.lift ?? 0) - height / 2;
    const y = Math.min(1 - halfHeight, Math.max(halfHeight, desiredY));
    // 小さくなったコマでも、字形が各辺の余白に入り込まないようにする。
    const travel = 1 - 2 * TEXT_PADDING;
    return {
      x: 0.5 + shift * travel,
      y: 0.5 + (y - 0.5) * travel,
      width: restingSize * scale,
      height: height * scale,
      rotation,
      delay: pose.delay ?? preset.delay,
    };
  });
}
