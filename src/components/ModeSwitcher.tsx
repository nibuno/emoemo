import Segmented, { type SegmentedOption } from "./Segmented";

export type CreationMode = "text" | "sequence" | "motion";

interface ModeSwitcherProps {
  mode: CreationMode;
  onChange: (mode: CreationMode) => void;
}

const MODE_OPTIONS: readonly SegmentedOption<CreationMode>[] = [
  { value: "text", label: "ひとこと" },
  { value: "sequence", label: "コマ送り" },
  { value: "motion", label: "動く文字" },
];

function ModeSwitcher({ mode, onChange }: ModeSwitcherProps) {
  return (
    <div className="max-[359px]:[&_button]:px-3">
      <span className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2 select-none">
        つくり方
      </span>
      <Segmented options={MODE_OPTIONS} value={mode} onChange={onChange} label="つくり方" />
    </div>
  );
}

export default ModeSwitcher;
