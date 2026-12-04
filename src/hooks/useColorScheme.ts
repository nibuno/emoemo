import { useCallback, useEffect, useState } from "react";
import type { ColorScheme } from "../types";
import { loadColorScheme, saveColorScheme } from "../utils/colorScheme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemColorScheme(): ColorScheme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

/** 手で選んだ配色を優先し、選んでいなければ OS の設定に合わせる */
export function useColorScheme() {
  const [chosen, setChosen] = useState(() => loadColorScheme());
  const [system, setSystem] = useState(() => systemColorScheme());
  const scheme = chosen ?? system;

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setSystem(event.matches ? "dark" : "light");
    };
    query.addEventListener("change", handleChange);
    return () => { query.removeEventListener("change", handleChange); };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", scheme === "dark");
  }, [scheme]);

  const toggle = useCallback(() => {
    const next = scheme === "dark" ? "light" : "dark";
    saveColorScheme(next);
    setChosen(next);
  }, [scheme]);

  return { scheme, toggle };
}
