import { useId } from "react";
import { usePreviewCanvas } from "../hooks/usePreviewCanvas";
import type { SavedEmojiFrame } from "../types/emojiRain";
import { MOTION_PRESETS, type MotionEffect } from "../utils/textMotions";
import Button from "./Button";

const OPTIONS = [
  { value: "bounce", label: "ぴょんぴょん" },
  { value: "shake", label: "ふるふる" },
  { value: "bow", label: "ぺこり" },
  { value: "peek", label: "ちらっ" },
  { value: "impact", label: "どん！" },
  { value: "spin", label: "くるん" },
  { value: "glide", label: "すーっ" },
  { value: "sleep", label: "すやすや" },
] as const;

interface ThumbnailProps {
  frame: SavedEmojiFrame;
  backgroundColor: string | null;
}

function MotionThumbnail({ frame, backgroundColor, effect, playing }: ThumbnailProps & {
  effect: MotionEffect;
  playing: boolean;
}) {
  const ref = usePreviewCanvas({
    ...frame,
    text: frame.text.trim() ? frame.text : MOTION_PRESETS[effect].example,
    backgroundColor,
    size: 36,
    motion: effect,
    playing,
  });
  return <canvas ref={ref} aria-hidden="true" data-transparent={backgroundColor === null} className="h-9 w-9 shrink-0 rounded" />;
}

interface MotionPickerProps extends ThumbnailProps {
  motion: MotionEffect;
  onChange: (motion: MotionEffect) => void;
  playing: boolean;
  onTogglePlaying: () => void;
}

export default function MotionPicker({ frame, backgroundColor, motion, onChange, playing, onTogglePlaying }: MotionPickerProps) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="mt-2 min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span id={labelId} className="text-sm font-bold text-gray-700 dark:text-gray-300">{frame.text.trim() ? "動きの種類" : "動きの見本"}</span>
        <Button variant="ghost" size="sm" onClick={onTogglePlaying}>
          {playing ? "プレビューを止める" : "プレビューを再生"}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={motion === value}
            onClick={() => onChange(value)}
            className="flex min-w-0 items-center justify-center gap-1 rounded-xl min-[360px]:gap-2 border border-gray-200 px-1 py-2
              text-xs font-bold text-gray-700 hover:border-gray-400 aria-pressed:border-gray-900 aria-pressed:ring-1
              aria-pressed:ring-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2
              dark:border-gray-700 dark:text-gray-200 dark:aria-pressed:border-gray-100 dark:aria-pressed:ring-gray-100 sm:flex-col"
          >
            <MotionThumbnail frame={frame} backgroundColor={backgroundColor} effect={value} playing={playing} />
            <span className="whitespace-nowrap">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
