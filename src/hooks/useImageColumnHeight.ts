import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

// App の 2 カラムが始まる Tailwind の lg と揃える。
const desktop = window.matchMedia("(min-width: 64rem)");

function subscribeDesktop(notify: () => void) {
  desktop.addEventListener("change", notify);
  return () => desktop.removeEventListener("change", notify);
}

export function useImageColumnHeight(isImage: boolean) {
  const isDesktop = useSyncExternalStore(subscribeDesktop, () => desktop.matches);
  const columnRef = useRef<HTMLDivElement>(null);
  const [imageColumnHeight, setHeight] = useState<number>();
  // GIF のまま初めて PC 幅になった場合も、描画前に画像の配置で一度だけ測る。
  const imageLayout = isImage || (isDesktop && imageColumnHeight === undefined);

  useLayoutEffect(() => {
    const column = columnRef.current;
    if (!isDesktop || !imageLayout || !column) return;
    const measure = () => {
      if (desktop.matches) setHeight(column.getBoundingClientRect().height);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(column);
    return () => observer.disconnect();
  }, [isDesktop, imageLayout]);

  return { columnRef, imageColumnHeight, imageLayout };
}
