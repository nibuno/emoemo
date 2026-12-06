import { useEffect, useState } from "react";
import { BACKGROUND_COLORS, CANVAS_SIZE, FONTS } from "../constants";
import type { ThemePreviewImages, ThemePreviewProps } from "../types/themePreview";
import type { GifFrame } from "../types/gif";
import type { MotionEffect } from "../utils/textMotions";
import { usePreviewCanvas } from "../hooks/usePreviewCanvas";
import { renderEmojiDataUrl } from "../utils/emojiImage";

/** Slack の実際の配色。本文・補助文字・リアクションのピルで使う */
interface SlackTheme {
  label: string;
  bg: string;
  fg: string;
  sub: string;
  border: string;
  pillBg: string;
  pillLine: string;
  onBg: string;
  onLine: string;
  onFg: string;
}

const THEMES: readonly SlackTheme[] = [
  {
    label: "ライトテーマ",
    bg: BACKGROUND_COLORS.white,
    fg: "#1D1C1D",
    sub: "#616061",
    border: "#e5e7eb",
    pillBg: "#ffffff",
    pillLine: "#dddddd",
    onBg: "#E8F5FA",
    onLine: "#1264A3",
    onFg: "#1264A3",
  },
  {
    label: "ダークテーマ",
    bg: BACKGROUND_COLORS.dark,
    fg: "#D1D2D3",
    sub: "#ABABAD",
    border: "transparent",
    pillBg: "#222529",
    pillLine: "#35373B",
    onBg: "#163B54",
    onLine: "#1D9BD1",
    onFg: "#4EC2FF",
  },
];

const SAMPLE_MESSAGE = "リリース完了しました";
const AVATAR = `${import.meta.env.BASE_URL}favicon.png`;

/**
 * 絵文字が入る場所。Slackの再現なので、未入力でも絵文字と同じ寸法を占める。
 * 文字を置くと幅が変わって、実際の見え方とずれてしまう
 */
function EmptySlot({ size, color }: { size: number; color: string }) {
  return (
    <span
      aria-hidden="true"
      className="shrink-0 rounded-sm border border-dashed"
      style={{ width: size, height: size, borderColor: color, opacity: 0.5 }}
    />
  );
}

/** GIF の生成を待つ間も、入力中の文字を同じ動きの先頭コマで見せる。 */
function PendingMotion({ frame, motion, backgroundColor, size }: {
  frame: GifFrame;
  motion: MotionEffect;
  backgroundColor: string | null;
  size: number;
}) {
  const ref = usePreviewCanvas({
    text: frame.text, textColor: frame.textColor, fontFamily: FONTS[frame.fontIndex].value,
    motion, size, backgroundColor,
  });
  return <canvas ref={ref} role="img" aria-label={frame.text} style={{ width: size, height: size }} className="shrink-0" />;
}

function ReactionPill({
  theme,
  isMine,
  count,
  children,
}: {
  theme: SlackTheme;
  isMine: boolean;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border py-0.5 pr-[7px] pl-[5px] text-[11px] font-semibold"
      style={{
        backgroundColor: isMine ? theme.onBg : theme.pillBg,
        borderColor: isMine ? theme.onLine : theme.pillLine,
        color: isMine ? theme.onFg : theme.sub,
      }}
    >
      {children}
      <span className="tabular-nums">{count}</span>
    </span>
  );
}

function ThemePreview({ frames, currentIndex, backgroundColor, motionSrc, motion }: ThemePreviewProps) {
  const [images, setImages] = useState<ThemePreviewImages | null>(null);
  const frame = frames[currentIndex];
  const stillSrc = images?.frames === frames && images.backgroundColor === backgroundColor
    ? images.srcs[currentIndex]
    : null;

  const src = motion ? motionSrc : stillSrc;

  useEffect(() => {
    if (motion) return;
    let current = true;
    // コマ送りのたびに描かないよう、全コマを先に描いておく
    void Promise.all(frames.map((frame) => (
      frame.text.trim()
        ? renderEmojiDataUrl({
          text: frame.text,
          fontFamily: FONTS[frame.fontIndex].value,
          textColor: frame.textColor,
          backgroundColor,
          size: CANVAS_SIZE,
        }).catch(() => null)
        : Promise.resolve(null)
    ))).then((srcs) => {
      if (current) setImages({ frames, backgroundColor, srcs });
    });
    return () => { current = false; };
  }, [frames, backgroundColor, motion]);

  function emoji(size: number, borderColor: string) {
    if (src) return <img src={src} alt={frame?.text ?? ""} width={size} height={size} className="shrink-0" />;
    if (motion && frame?.text.trim()) return <PendingMotion frame={frame} motion={motion} backgroundColor={backgroundColor} size={size} />;
    return <EmptySlot size={size} color={borderColor} />;
  }

  return (
    <section aria-labelledby="theme-preview-title" className="flex flex-col gap-2">
      <h3 id="theme-preview-title" className="text-sm font-bold text-gray-700 dark:text-gray-300">
        プレビュー
      </h3>

      {THEMES.map((theme) => (
        <figure
          key={theme.label}
          className="m-0 flex min-w-0 flex-col gap-2 rounded-xl border p-3"
          style={{ backgroundColor: theme.bg, color: theme.fg, borderColor: theme.border }}
        >
          <figcaption className="text-[10px] font-bold tracking-wider" style={{ color: theme.sub }}>
            {theme.label}
          </figcaption>

          <div className="flex gap-2">
            <img
              src={AVATAR}
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded-lg bg-white object-contain"
            />
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <b className="text-[13px] font-bold">あなた</b>
                <span className="text-[11px]" style={{ color: theme.sub }}>14:32</span>
              </div>
              <p className="m-0 flex flex-wrap items-center gap-1 text-[13px] leading-snug">
                {SAMPLE_MESSAGE}
                {emoji(22, theme.sub)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pl-10">
            <ReactionPill theme={theme} isMine count={3}>
              {emoji(18, theme.onFg)}
            </ReactionPill>
            <ReactionPill theme={theme} isMine={false} count={5}>🎉</ReactionPill>
            <ReactionPill theme={theme} isMine={false} count={1}>👀</ReactionPill>
          </div>
        </figure>
      ))}

    </section>
  );
}

export default ThemePreview;
