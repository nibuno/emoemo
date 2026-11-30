import { useEffect, useState } from "react";
import { BACKGROUND_COLORS, CANVAS_SIZE, FONTS } from "../constants";
import type { ThemePreviewImages, ThemePreviewProps } from "../types/themePreview";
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

/** 他の絵文字と並べたときに埋もれないかを見るための、ピッカーの中身 */
const PICKER_EMOJIS = ["😀", "🎉", "🙏", null, "🔥", "👀", "✅", "💮"] as const;

const SAMPLE_MESSAGE = "リリース完了しました";
const AVATAR = `${import.meta.env.BASE_URL}favicon.png`;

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

function ThemePreview({ frames, currentIndex, backgroundColor }: ThemePreviewProps) {
  const [images, setImages] = useState<ThemePreviewImages | null>(null);
  const frame = frames[currentIndex];
  const src = images?.frames === frames && images.backgroundColor === backgroundColor
    ? images.srcs[currentIndex]
    : null;

  useEffect(() => {
    let current = true;
    // コマ送りのたびに描かないよう、全コマを先に描いておく
    Promise.all(frames.map((frame) => (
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
  }, [frames, backgroundColor]);

  const alt = frame?.text.trim() ? frame.text : "";

  return (
    <section aria-labelledby="theme-preview-title" className="flex flex-col gap-2">
      <h3 id="theme-preview-title" className="text-sm font-bold text-gray-700">
        Slackでの見え方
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
                {src
                  ? <img src={src} alt={alt} width={22} height={22} className="shrink-0" />
                  : <span className="text-[11px]" style={{ color: theme.sub }}>未入力</span>}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pl-10">
            <ReactionPill theme={theme} isMine count={3}>
              {src
                ? <img src={src} alt={alt} width={18} height={18} className="shrink-0" />
                : <span style={{ color: theme.sub }}>？</span>}
            </ReactionPill>
            <ReactionPill theme={theme} isMine={false} count={5}>🎉</ReactionPill>
            <ReactionPill theme={theme} isMine={false} count={1}>👀</ReactionPill>
          </div>
        </figure>
      ))}

      {/* 他の絵文字に埋もれないかを見る */}
      <figure
        className="m-0 min-w-0 rounded-xl p-3"
        style={{ backgroundColor: THEMES[1].bg, color: THEMES[1].fg }}
      >
        <figcaption className="mb-2 text-[10px] font-bold tracking-wider" style={{ color: THEMES[1].sub }}>
          絵文字ピッカーの中
        </figcaption>
        <div className="grid grid-cols-8 gap-1">
          {PICKER_EMOJIS.map((emoji) => (
            <span
              key={emoji ?? "mine"}
              className="grid aspect-square place-items-center rounded text-base"
              style={emoji === null ? { outline: `2px solid ${THEMES[1].onLine}`, outlineOffset: "1px" } : undefined}
            >
              {emoji ?? (src
                ? <img src={src} alt={alt} width={22} height={22} />
                : <span className="text-[10px]" style={{ color: THEMES[1].sub }}>—</span>)}
            </span>
          ))}
        </div>
      </figure>
    </section>
  );
}

export default ThemePreview;
