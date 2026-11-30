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
      <div>
        <label className="block text-sm font-bold text-gray-700 mb-2 select-none">
          文字色
        </label>
        <div className="flex gap-3 flex-wrap">
          {colorOptions.map((color) => (
            <button
              key={color.value}
              type="button"
              onClick={() => onColorChange(color.value)}
              aria-pressed={textColor === color.value}
              title={color.label}
              aria-label={color.label}
              className={`w-8 h-8 rounded-full transition-transform
                focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 ${
                textColor === color.value ? '' : 'hover:scale-110'
              }`}
              style={{
                backgroundColor: color.value,
                boxShadow: textColor === color.value
                  ? `0 0 0 2px white, 0 0 0 4px ${color.value}`
                  : undefined,
              }}
            />
          ))}
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-bold text-gray-700 select-none">背景</legend>
        <Segmented
          options={BACKGROUND_OPTIONS}
          value={background}
          onChange={onBackgroundChange}
          label="背景"
        />
      </fieldset>
    </div>
  );
}

export default ColorPanel;
