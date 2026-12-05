import { useMemo } from "react";
import Button from "./Button";
import Segmented, { type SegmentedOption } from "./Segmented";

export interface TempoOption {
  label: string;
  delay: number;
}

interface GifControlsProps {
  isPlaying: boolean;
  onTogglePlaying: () => void;
  tempoOptions: readonly TempoOption[];
  tempoIndex: number;
  onTempoChange: (index: number) => void;
  currentIndex: number;
  frameCount: number;
}

function GifControls({
  isPlaying,
  onTogglePlaying,
  tempoOptions,
  tempoIndex,
  onTempoChange,
  currentIndex,
  frameCount,
}: GifControlsProps) {
  const tempoChoices = useMemo<readonly SegmentedOption<number>[]>(
    () => tempoOptions.map((tempo, index) => ({ value: index, label: tempo.label })),
    [tempoOptions],
  );

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex items-center gap-3">
        <Button variant="secondary" size="sm" onClick={onTogglePlaying}>
          {isPlaying ? "一時停止" : "再生"}
        </Button>
        <span className="text-xs text-gray-500 dark:text-gray-400">{currentIndex + 1} / {frameCount}</span>
      </div>
      <Segmented
        options={tempoChoices}
        value={tempoIndex}
        onChange={onTempoChange}
        label="GIFのテンポ"
      />
    </div>
  );
}

export default GifControls;
