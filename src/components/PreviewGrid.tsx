import { useRef } from "react";
import { usePreviewCanvas } from "../hooks/usePreviewCanvas";
import { playCheckFeedback } from "../utils/checkFeedback";
import { CANVAS_SIZE } from "../constants";

interface Font {
  value: string;
  label: string;
}

interface PreviewGridProps {
  text: string;
  textColor: string;
  backgroundColor: string | null;
  fonts: readonly Font[];
  selectedFontIndex: number;
  onFontSelect: (index: number) => void;
}

/** 未入力のときに出す見本。実際の絵文字と同じ2行で、かなでフォントの差が見える */
const SAMPLE_TEXT = "えも\nemo";
const SAMPLE_COLOR = "#d1d5db";

function FontCard({
  text,
  textColor,
  backgroundColor,
  font,
  isSelected,
  onClick,
}: {
  text: string;
  textColor: string;
  backgroundColor: string | null;
  font: Font;
  isSelected: boolean;
  onClick: () => void;
}) {
  const isEmpty = !text.trim();
  const checkRef = useRef<HTMLSpanElement>(null);
  const canvasRef = usePreviewCanvas({
    text: isEmpty ? SAMPLE_TEXT : text,
    fontFamily: font.value,
    textColor: isEmpty ? SAMPLE_COLOR : textColor,
    backgroundColor,
    size: CANVAS_SIZE,
  });

  return (
    <button
      type="button"
      onClick={() => {
        if (!isSelected && checkRef.current) {
          playCheckFeedback(checkRef.current, { peak: 1.25, duration: 360, distance: 26 });
        }
        onClick();
      }}
      aria-pressed={isSelected}
      className={`group relative grid min-w-0 rounded-xl select-none
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 dark:focus-visible:outline-gray-100
        ${isSelected ? "z-1" : ""}`}
    >
      <span className={`spring-press pointer-events-none relative flex min-w-0 flex-col items-center gap-1 p-1.5 rounded-xl
        bg-white dark:bg-gray-900 [--press-transform:scale(.93)] ${isSelected
          ? 'shadow-[inset_0_0_0_2.5px_#111827] dark:shadow-[inset_0_0_0_2.5px_#f3f4f6]'
          : 'shadow-[inset_0_0_0_1.5px_#e5e7eb] group-hover:shadow-[inset_0_0_0_1.5px_#9ca3af] dark:shadow-[inset_0_0_0_1.5px_#374151] dark:group-hover:shadow-[inset_0_0_0_1.5px_#6b7280]'}`}>
        <canvas
          ref={canvasRef}
          data-transparent={backgroundColor === null}
          className="aspect-square w-full max-w-18 rounded-lg border border-gray-100 dark:border-gray-800"
        />
        <span className={`text-xs font-bold ${isSelected ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'}`}>
          {font.label}
        </span>
        <span
          ref={checkRef}
          aria-hidden="true"
          className={`absolute -top-1.5 -right-1.5 grid h-[18px] w-[18px] place-items-center
            rounded-full bg-gray-900 text-[11px] font-bold text-white dark:bg-gray-100 dark:text-gray-900
            ${isSelected ? "" : "invisible"}`}
        >
          ✓
        </span>
      </span>
    </button>
  );
}

function PreviewGrid({ text, textColor, backgroundColor, fonts, selectedFontIndex, onFontSelect }: PreviewGridProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-bold text-gray-700 dark:text-gray-300 select-none">フォント</legend>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {fonts.map((font, index) => (
          <FontCard
            key={font.value}
            text={text}
            textColor={textColor}
            backgroundColor={backgroundColor}
            font={font}
            isSelected={selectedFontIndex === index}
            onClick={() => onFontSelect(index)}
          />
        ))}
      </div>
    </fieldset>
  );
}

export default PreviewGrid;
