import { useEffect, useRef } from "react";
import { renderTextToCanvas } from "../utils/textRenderer";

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

const CANVAS_SIZE = 128;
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
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = CANVAS_SIZE * dpr;
    canvas.height = CANVAS_SIZE * dpr;
    ctx.scale(dpr, dpr);

    const isEmpty = !text.trim();
    const displayText = isEmpty ? SAMPLE_TEXT : text;

    renderTextToCanvas(ctx, {
      lines: displayText.split("\n"),
      fontFamily: font.value,
      textColor: isEmpty ? SAMPLE_COLOR : textColor,
      backgroundColor,
      canvasWidth: CANVAS_SIZE,
      canvasHeight: CANVAS_SIZE,
    });
  }, [text, textColor, backgroundColor, font.value]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isSelected}
      className={`
        relative flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white
        transition-shadow duration-150 select-none
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900
        ${isSelected
          ? 'shadow-[inset_0_0_0_2.5px_#111827]'
          : 'shadow-[inset_0_0_0_1.5px_#e5e7eb] hover:shadow-[inset_0_0_0_1.5px_#9ca3af]'}
      `}
    >
      <canvas
        ref={canvasRef}
        data-transparent={backgroundColor === null}
        className="aspect-square w-full max-w-18 rounded-lg border border-gray-100"
      />
      <span className={`text-xs font-bold ${isSelected ? 'text-gray-900' : 'text-gray-500'}`}>
        {font.label}
      </span>
      {isSelected && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-1.5 grid h-[18px] w-[18px] place-items-center
            rounded-full bg-gray-900 text-[11px] font-bold text-white"
        >
          ✓
        </span>
      )}
    </button>
  );
}

function PreviewGrid({ text, textColor, backgroundColor, fonts, selectedFontIndex, onFontSelect }: PreviewGridProps) {
  return (
    <div>
      <label className="block text-sm font-bold text-gray-700 mb-2 select-none">
        フォント
      </label>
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
    </div>
  );
}

export default PreviewGrid;
