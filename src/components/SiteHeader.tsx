import type { Ref } from "react";
import ColorSchemeToggle from "./ColorSchemeToggle";

interface SiteHeaderProps {
  logoRef?: Ref<HTMLButtonElement>;
  onLogoClick?: () => void;
}

/**
 * ロゴは常にトップへのリンク。トップページではすでにそこにいるので、
 * 代わりに隠し機能（連打で絵文字の雨）のボタンになる。
 */
export default function SiteHeader({ logoRef, onLogoClick }: SiteHeaderProps) {
  const logoClass = "inline-block text-2xl font-bold text-gray-900 dark:text-gray-100 select-none";

  return (
    <header className="border-b border-gray-200 dark:border-gray-800">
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
        <span className="text-sm text-gray-500 dark:text-gray-400 select-none">かんたん emoji メーカー</span>
        <div className="ml-auto self-center">
          <ColorSchemeToggle />
        </div>
      </div>
    </header>
  );
}
