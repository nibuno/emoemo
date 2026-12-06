import { useRef } from "react";
import { flushSync } from "react-dom";
import { useColorScheme } from "../hooks/useColorScheme";

/** 押すと反対の配色になる。アイコンは押したあとの配色を表す */
function ColorSchemeToggle() {
  const { scheme, toggle } = useColorScheme();
  const isDark = scheme === "dark";

  const iconRef = useRef<HTMLSpanElement>(null);

  function switchScheme(button: HTMLButtonElement) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      toggle();
      return;
    }

    function showNewScheme() {
      // 新しい配色とアイコンが DOM に反映されてから、ブラウザーに撮影させる。
      flushSync(toggle);
      iconRef.current?.animate([
        { transform: "rotate(-90deg) scale(0)" },
        { transform: "rotate(0) scale(1.25)", offset: 0.6 },
        { transform: "rotate(0) scale(1)" },
      ], { duration: 420, easing: "ease-out" });
    }

    if (!document.startViewTransition) {
      showNewScheme();
      return;
    }
    const { left, top, width, height } = button.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--scheme-origin", `${x}px ${y}px`);
    rootStyle.setProperty("--scheme-radius", `${radius}px`);
    document.startViewTransition(showNewScheme);
  }

  return (
    <button
      type="button"
      onClick={(event) => switchScheme(event.currentTarget)}
      aria-pressed={isDark}
      aria-label="ダークモード"
      title={isDark ? "ライトモードにする" : "ダークモードにする"}
      className="group grid size-8 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <span className="spring-press pointer-events-none grid place-items-center rounded-[inherit] [--press-transform:scale(.9)]
        text-gray-600 group-hover:bg-gray-100 group-hover:text-gray-900 dark:text-gray-400 dark:group-hover:bg-gray-800 dark:group-hover:text-gray-100">
        <span ref={iconRef}>
          {isDark ? (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
            </svg>
          )}
        </span>
      </span>
    </button>
  );
}

export default ColorSchemeToggle;
