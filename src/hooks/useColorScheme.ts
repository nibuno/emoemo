import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import type { ColorScheme } from "../types";
import { loadColorScheme, saveColorScheme, subscribeColorScheme } from "../utils/colorScheme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * 切り替えた瞬間だけ transition を止める。止めないと、背景は一瞬で変わるのに
 * ボタンなどの部品だけ遅れて色が変わり、ちらついて見える
 */
function applyColorScheme(scheme: ColorScheme): void {
  const root = document.documentElement;
  root.classList.add("color-scheme-switching");
  root.classList.toggle("dark", scheme === "dark");
  // スタイルを計算させて、transition なしの状態で新しい色を確定させる
  void window.getComputedStyle(document.body).backgroundColor;
  setTimeout(() => { root.classList.remove("color-scheme-switching"); }, 1);
}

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
    // 作成ページとプライバシーポリシーを並べて開いていても、配色をそろえる
    const unsubscribe = subscribeColorScheme(setChosen);
    return () => {
      query.removeEventListener("change", handleChange);
      unsubscribe();
    };
  }, []);

  // 古い配色のまま1フレーム描かれないよう、描画の前に付け替える
  useLayoutEffect(() => {
    if (document.documentElement.classList.contains("dark") === (scheme === "dark")) return;
    applyColorScheme(scheme);
  }, [scheme]);

  const toggle = useCallback(() => {
    const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
    saveColorScheme(next);
    setChosen(next);
  }, []);

  return { scheme, toggle };
}
