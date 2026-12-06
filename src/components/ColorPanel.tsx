import Segmented, { type SegmentedOption } from "./Segmented";
import type { BackgroundMode } from "../types";

const BACKGROUND_OPTIONS: readonly SegmentedOption<BackgroundMode>[] = [
  { value: "white", label: "白" },
  { value: "dark", label: "黒" },
  { value: "transparent", label: "透明" },
];

interface ColorOption {
  value: string;
  label: string;
}

interface ColorPanelProps {
  textColor: string;
  background: BackgroundMode;
  colorOptions: readonly ColorOption[];
  onColorChange: (color: string) => void;
  onBackgroundChange: (background: BackgroundMode) => void;
}

function ColorPanel({
  textColor,
  background,
  colorOptions,
  onColorChange,
  onBackgroundChange,
}: ColorPanelProps) {
  return (
    <div className="flex flex-col gap-3">
      <fieldset>
        <legend className="mb-2 text-sm font-bold text-gray-700 dark:text-gray-300 select-none">文字色</legend>
        <div className="flex gap-3 flex-wrap">
          {colorOptions.map((color) => (
            <button
              key={color.value}
              type="button"
              onClick={(event) => {
                onColorChange(color.value);
                if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
                event.currentTarget.lastElementChild?.animate([
                  { transform: "scale(1)", opacity: 0.9 },
                  { transform: "scale(2)", opacity: 0 },
                ], { duration: 480, easing: "cubic-bezier(.2,.8,.3,1)" });
              }}
              aria-pressed={textColor === color.value}
              title={color.label}
              aria-label={color.label}
              // ホバーで広がった縁も、押し込んでいる間はクリックできる。
              className={`group relative size-8 rounded-full
                focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 dark:focus-visible:outline-gray-100
                ${textColor === color.value ? "" : "motion-safe:hover:before:absolute motion-safe:hover:before:-inset-[5%] before:rounded-full"}`}
            >
              <span
                aria-hidden="true"
                className={`spring-press pointer-events-none absolute inset-0 rounded-full [--press-transform:scale(.8)]
                  [--swatch-gap:white] dark:[--swatch-gap:var(--color-gray-950)] dark:[--swatch-ring:var(--color-gray-100)]
                  dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]
                  ${textColor === color.value ? "" : "motion-safe:group-hover:group-not-active:transform-[scale(1.1)]"}`}
                style={{
                  backgroundColor: color.value,
                  boxShadow: textColor === color.value
                    ? `0 0 0 2px var(--swatch-gap), 0 0 0 4px var(--swatch-ring, ${color.value})`
                    : undefined,
                }}
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full border-2 opacity-0"
                style={{ borderColor: color.value }} />
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-bold text-gray-700 dark:text-gray-300 select-none">背景</legend>
        <Segmented
          options={BACKGROUND_OPTIONS}
          value={background}
          onChange={onBackgroundChange}
        />
      </fieldset>
    </div>
  );
}

export default ColorPanel;
