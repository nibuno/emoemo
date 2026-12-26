import { MAX_GIF_FRAMES } from "../constants";
import type { BackgroundMode } from "../types";
import type { EditorAction, EditorState } from "../types/editor";
import type { GifFrame } from "../types/gif";

export function createEditorState(background: BackgroundMode): EditorState {
  return {
    mode: "text",
    motion: "bounce",
    frames: [{ text: "", textColor: "#000000", fontIndex: 0 }],
    selectedIndex: 0,
    tempoIndex: 1,
    background,
    pendingSuggestion: null,
  };
}

function appendEmptyFrame(frames: GifFrame[]): GifFrame[] {
  return [...frames, { ...frames[frames.length - 1], text: "" }];
}

function clearSuggestion(state: EditorState): EditorState {
  return state.pendingSuggestion ? { ...state, pendingSuggestion: null } : state;
}

function applyStyle(state: EditorState, index: number, textColor: string, fontIndex: number): EditorState {
  const frame = state.frames[index];
  // 手で同じ書式を選び直したときも提案は取り消す。プレビュー用のコマは作り直さない。
  if (frame.textColor === textColor && frame.fontIndex === fontIndex) return clearSuggestion(state);
  const frames = state.frames.slice();
  frames[index] = { ...frame, textColor, fontIndex };
  return { ...state, frames, pendingSuggestion: null };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const { frames, selectedIndex, pendingSuggestion } = state;

  switch (action.type) {
    case "changeMode": {
      const needsSecondFrame = action.mode === "sequence" && frames.length === 1;
      if (state.mode === action.mode && selectedIndex === 0 && !needsSecondFrame) return clearSuggestion(state);
      return {
        ...state,
        mode: action.mode,
        frames: needsSecondFrame ? appendEmptyFrame(frames) : frames,
        selectedIndex: 0,
        pendingSuggestion: null,
      };
    }
    case "addFrame":
      if (frames.length >= MAX_GIF_FRAMES) return state;
      return { ...state, frames: appendEmptyFrame(frames), selectedIndex: frames.length, pendingSuggestion: null };

    case "deleteFrame": {
      if (frames.length <= 2 || !frames[action.index]) return state;
      const next = frames.filter((_, index) => index !== action.index);
      const selection = selectedIndex > action.index ? selectedIndex - 1 : Math.min(selectedIndex, next.length - 1);
      return { ...state, frames: next, selectedIndex: selection, pendingSuggestion: null };
    }
    case "selectFrame":
      if (selectedIndex === action.index || !frames[action.index]) return state;
      return { ...state, selectedIndex: action.index, pendingSuggestion: null };

    case "changeText": {
      const frame = frames[action.index];
      if (!frame || frame.text === action.text) return state;
      const next = frames.slice();
      next[action.index] = { ...frame, text: action.text };
      return { ...state, frames: next, pendingSuggestion: null };
    }
    case "changeColor":
      return applyStyle(state, selectedIndex, action.textColor, frames[selectedIndex].fontIndex);
    case "changeFont":
      return applyStyle(state, selectedIndex, frames[selectedIndex].textColor, action.fontIndex);
    case "changeMotion":
      if (state.motion === action.motion) return clearSuggestion(state);
      return { ...state, motion: action.motion, pendingSuggestion: null };

    case "changeTempo":
      return state.tempoIndex === action.tempoIndex ? state : { ...state, tempoIndex: action.tempoIndex };
    case "changeBackground":
      return state.background === action.background ? state : { ...state, background: action.background };

    case "requestSuggestion":
      if (pendingSuggestion?.requestId === action.requestId) return state;
      return { ...state, pendingSuggestion: { requestId: action.requestId, index: selectedIndex } };
    case "receiveSuggestion": {
      if (pendingSuggestion?.requestId !== action.requestId) return state;
      const styled = applyStyle(state, pendingSuggestion.index, action.textColor, action.fontIndex);
      return action.motion ? { ...styled, motion: action.motion } : styled;
    }
    case "failSuggestion":
      return pendingSuggestion?.requestId === action.requestId ? clearSuggestion(state) : state;
  }

  const unhandled: never = action;
  return unhandled;
}
