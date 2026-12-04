export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedProps<T extends string | number> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /**
   * スクリーンリーダー向けのグループ名。
   * fieldset と legend の中に置くときは省略する。グループが二重に読み上げられるため
   */
  label?: string;
}

/** どれか1つを選ぶ操作はこれに統一する。受け皿の中で白いつまみが動く */
function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: SegmentedProps<T>) {
  return (
    <div role={label ? "group" : undefined} aria-label={label} className="inline-flex gap-0.5 rounded-full bg-gray-100 p-1 dark:bg-gray-800">
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onChange(option.value)}
            className={`min-h-8 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gray-900 dark:focus-visible:outline-gray-100 ${
              isSelected
                ? "bg-white text-gray-900 shadow-sm dark:bg-gray-600 dark:text-white"
                : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default Segmented;
