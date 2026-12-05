import Button from "./Button";
import { useColorScheme } from "../hooks/useColorScheme";

/** 押すと反対の配色になる。アイコンは押したあとの配色を表す */
function ColorSchemeToggle() {
  const { scheme, toggle } = useColorScheme();
  const isDark = scheme === "dark";

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={toggle}
      aria-pressed={isDark}
      aria-label="ダークモード"
      title={isDark ? "ライトモードにする" : "ダークモードにする"}
      className="w-8 px-0"
    >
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
    </Button>
  );
}

export default ColorSchemeToggle;
