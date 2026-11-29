import Button from "./Button";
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

interface SettingsPanelProps {
  text: string;
  textColor: string;
  background: BackgroundMode;
  colorOptions: readonly ColorOption[];
  onTextChange: (text: string) => void;
  onColorChange: (color: string) => void;
  onBackgroundChange: (background: BackgroundMode) => void;
  onSurprise: () => void;
  surpriseLoading: boolean;
  surpriseError: string | null;
  surpriseReason: string | null;
  showTextInput?: boolean;
}

function SettingsPanel({
  text,
  textColor,
  background,
  colorOptions,
  onTextChange,
  onColorChange,
  onBackgroundChange,
  onSurprise,
  surpriseLoading,
  surpriseError,
  surpriseReason,
  showTextInput = true,
}: SettingsPanelProps) {
  const surpriseDisabled = !text.trim() || surpriseLoading;

  return (
    <div className="flex flex-col gap-6">

      {/* テキスト入力・おまかせ */}
      <div>
        {showTextInput && (
          <>
            <label className="block text-sm font-bold text-gray-700 mb-2 select-none">
              テキスト
            </label>
            <textarea
              value={text}
              onChange={(e) => onTextChange(e.target.value)}
              placeholder={"テキストを\n入力してね"}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm
                focus:ring-2 focus:ring-gray-400 focus:border-transparent
                resize-none"
            />
          </>
        )}

        {/* おまかせは主役ではないので secondary */}
        <Button
          variant="secondary"
          fullWidth
          onClick={onSurprise}
          disabled={surpriseDisabled}
          className={showTextInput ? "mt-2" : ""}
        >
          {surpriseLoading ? (
            <>
              <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
                <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
              </svg>
              考え中...
            </>
          ) : (
            <>🎲 おまかせ</>
          )}
        </Button>
        {surpriseError && (
          <p className="mt-1 text-xs text-red-600">{surpriseError}</p>
        )}
        {!surpriseError && surpriseReason && (
          <p className="mt-1 text-xs text-gray-500">💭 {surpriseReason}</p>
        )}
      </div>

      {/* 文字色 */}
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

export default SettingsPanel;
