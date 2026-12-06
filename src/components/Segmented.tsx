import { useLayoutEffect, useRef } from "react";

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
  const selectedRef = useRef<HTMLButtonElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const requestedValue = useRef<T | null>(null);

  useLayoutEffect(() => {
    const button = selectedRef.current;
    const pill = pillRef.current;
    if (!button || !pill) return;

    // 押して縮んでいる最中でも、元のボタンの位置と幅に合わせる。
    const positionPill = (slide: boolean) => {
      const transform = `translateX(${button.offsetLeft}px)`;
      const width = `${button.offsetWidth}px`;
      // ResizeObserver の初回通知で、進行中のスライドを止めない。
      if (pill.style.transform === transform && pill.style.width === width) return;
      pill.style.transitionProperty = slide ? "transform, width" : "none";
      pill.style.transform = transform;
      pill.style.width = width;
    };
    positionPill(requestedValue.current === value);
    requestedValue.current = null;
    const observer = new ResizeObserver(() => positionPill(false));
    button.parentElement?.querySelectorAll("button").forEach((option) => observer.observe(option));
    return () => observer.disconnect();
  }, [options, value]);

  return (
    <div role={label ? "group" : undefined} aria-label={label} className="relative inline-flex gap-0.5 rounded-full bg-gray-100 p-1 dark:bg-gray-800">
      {options.some((option) => option.value === value) && (
        <span
          ref={pillRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-0 rounded-full bg-white shadow-sm dark:bg-gray-600
            transition-none motion-safe:duration-[380ms] motion-safe:ease-[cubic-bezier(.34,1.56,.64,1)]"
        />
      )}
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={String(option.value)}
            ref={isSelected ? selectedRef : undefined}
            type="button"
            aria-pressed={isSelected}
            onClick={() => {
              requestedValue.current = isSelected ? null : option.value;
              onChange(option.value);
            }}
            className={`group relative min-h-8 whitespace-nowrap rounded-full px-4 text-sm font-bold motion-safe:transition-colors
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gray-900 dark:focus-visible:outline-gray-100 ${
              isSelected
                ? "text-gray-900 dark:text-white"
                : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100"
            }`}
          >
            <span className="inline-block motion-safe:group-active:scale-[.94]">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default Segmented;
