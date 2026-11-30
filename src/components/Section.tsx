import type { ReactNode } from "react";

interface SectionProps {
  /** 画面には出さない。読み上げ用のかたまり名 */
  label: string;
  children: ReactNode;
}

/** 関係のある設定をひとかたまりにする。中を詰めて、かたまり同士を離す */
function Section({ label, children }: SectionProps) {
  return (
    <section aria-label={label} className="flex flex-col gap-3">
      {children}
    </section>
  );
}

export default Section;
