import { useCallback, useLayoutEffect, useRef, useState, type Dispatch } from "react";
import { COLOR_OPTIONS } from "../constants";
import type { EditorAction, EditorState } from "../types/editor";
import { fetchAutoStyle, type AutoStyleResult } from "../utils/autoStyle";

export function useAutoStyle(pendingSuggestion: EditorState["pendingSuggestion"], dispatch: Dispatch<EditorAction>) {
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  // 待ちが消えたら、次の応答を処理する前に通信も止める。後続の要求は中断しない。
  const pendingId = pendingSuggestion?.requestId;
  useLayoutEffect(() => {
    if (pendingId === undefined) return;
    const controller = controllerRef.current;
    return () => {
      if (controllerRef.current === controller) controller?.abort();
    };
  }, [pendingId]);

  const clearMessage = useCallback(() => {
    setError(null);
    setReason(null);
  }, []);

  const suggest = useCallback(async (text: string, includeMotion: boolean): Promise<AutoStyleResult | null> => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const requestId = ++requestIdRef.current;
    dispatch({ type: "requestSuggestion", requestId });
    clearMessage();

    try {
      const result = await fetchAutoStyle(text, { includeMotion, signal: controller.signal });
      if (controller.signal.aborted) return null;
      dispatch({
        type: "receiveSuggestion",
        requestId,
        textColor: COLOR_OPTIONS[result.colorIndex].value,
        fontIndex: result.fontIndex,
        motion: result.motion,
      });
      setReason(result.reason ?? null);
      return result;
    } catch (err) {
      if (controller.signal.aborted) return null;
      dispatch({ type: "failSuggestion", requestId });
      if (err instanceof DOMException && err.name === "AbortError") return null;
      setError("うまく選べませんでした。もう一度試してね");
      console.error(err);
      return null;
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }, [clearMessage, dispatch]);

  return { suggest, clearMessage, error, reason };
}
