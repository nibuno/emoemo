import Segmented, { type SegmentedOption } from "./Segmented";

export type OutputMode = "image" | "gif";

interface ModeSwitcherProps {
  mode: OutputMode;
  onChange: (mode: OutputMode) => void;
}

const MODE_OPTIONS: readonly SegmentedOption<OutputMode>[] = [
  { value: "image", label: "PNG" },
  { value: "gif", label: "GIF" },
];

function ModeSwitcher({ mode, onChange }: ModeSwitcherProps) {
  return (
    <div>
      <span className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2 select-none">
        形式
      </span>
      <Segmented options={MODE_OPTIONS} value={mode} onChange={onChange} label="保存形式" />
    </div>
  );
}

export default ModeSwitcher;
