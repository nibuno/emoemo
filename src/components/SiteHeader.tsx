import type { Ref } from "react";

interface SiteHeaderProps {
  logoRef?: Ref<HTMLButtonElement>;
  onLogoClick?: () => void;
}

/**
 * ロゴは常にトップへのリンク。トップページではすでにそこにいるので、
 * 代わりに隠し機能（連打で絵文字の雨）のボタンになる。
 */
export default function SiteHeader({ logoRef, onLogoClick }: SiteHeaderProps) {
  const logoClass = "inline-block text-2xl font-bold text-gray-900 select-none";

  return (
    <header className="border-b border-gray-200">
      <div className="max-w-2xl lg:max-w-5xl mx-auto px-8 py-4 flex items-baseline gap-3">
        {onLogoClick ? (
          <h1>
            <button type="button" ref={logoRef} onClick={onLogoClick}
              className={`${logoClass} cursor-pointer hover:animate-wiggle`}>
              emoemo
            </button>
          </h1>
        ) : (
          <a href="./" className={logoClass}>emoemo</a>
        )}
        <span className="text-sm text-gray-500 select-none">かんたん emoji メーカー</span>
      </div>
    </header>
  );
}
