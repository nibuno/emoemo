import { useEffect, useRef, useState, type RefObject } from "react";

/** measuring が true の間だけ要素の高さを測り、false になっても最後の値を返し続ける */
export function useRememberedHeight<T extends HTMLElement>(
  measuring: boolean,
): [RefObject<T | null>, number | undefined] {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState<number>();

  useEffect(() => {
    const element = ref.current;
    if (!measuring || !element) return;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, [measuring]);

  return [ref, height];
}
