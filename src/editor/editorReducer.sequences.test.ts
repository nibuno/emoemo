import { it } from "vitest";
import type { EditorAction, EditorState } from "../types/editor";
import { createEditorState, editorReducer } from "./editorReducer";

const initial = createEditorState("white");

function sequence(texts: string[], selectedIndex: number): EditorState {
  return {
    ...initial, mode: "sequence", motion: "shake", selectedIndex,
    frames: texts.map((text, fontIndex) => ({ text, fontIndex, textColor: "#000000" })),
  };
}

// 文字や選択位置が同じでも、削除で隣のコマに入れ替わる。テスト内だけで各コマに識別子を付ける。
interface Trace {
  frameIds: symbol[];
  lastRequestId: number;
  targetId: symbol | null;
}

function operations(state: EditorState, lastRequestId: number): EditorAction[] {
  const { frames, selectedIndex } = state;
  const fontIndex = frames[selectedIndex].fontIndex;
  const reply = (requestId: number): EditorAction => ({
    type: "receiveSuggestion", requestId,
    textColor: requestId % 2 === 0 ? "#0E9F6E" : "#3573E6",
    fontIndex: 4, motion: "bow",
  });
  return [
    { type: "changeMode", mode: "text" },
    { type: "changeMode", mode: "sequence" },
    { type: "changeMode", mode: "motion" },
    { type: "addFrame" },
    { type: "deleteFrame", index: selectedIndex },
    { type: "deleteFrame", index: (selectedIndex + frames.length - 1) % frames.length },
    { type: "selectFrame", index: (selectedIndex + 1) % frames.length },
    { type: "changeText", index: selectedIndex, text: "編集中" },
    { type: "changeColor", textColor: "#EF4444" },
    { type: "changeFont", fontIndex: (fontIndex + 1) % 6 },
    { type: "changeFont", fontIndex },
    { type: "changeMotion", motion: "spin" },
    { type: "changeTempo", tempoIndex: 2 },
    { type: "changeBackground", background: "dark" },
    { type: "requestSuggestion", requestId: lastRequestId + 1 },
    reply(lastRequestId),
    reply(lastRequestId - 1),
    { type: "failSuggestion", requestId: lastRequestId },
  ];
}

function follow(trace: Trace, before: EditorState, action: EditorAction): Trace {
  const { frameIds, lastRequestId } = trace;
  const { selectedIndex } = before;
  const cancelled = { ...trace, targetId: null };
  const append = () => ({ ...cancelled, frameIds: [...frameIds, Symbol()] });

  switch (action.type) {
    case "requestSuggestion":
      return { frameIds, lastRequestId: action.requestId, targetId: frameIds[selectedIndex] };
    case "receiveSuggestion":
    case "failSuggestion":
      return action.requestId === lastRequestId ? cancelled : trace;
    case "changeMode":
      return action.mode === "sequence" && frameIds.length === 1 ? append() : cancelled;
    case "addFrame":
      return frameIds.length === 6 ? trace : append();
    case "deleteFrame":
      if (frameIds.length <= 2) return trace;
      return { ...cancelled, frameIds: frameIds.filter((_, index) => index !== action.index) };
    case "selectFrame":
      return action.index === selectedIndex ? trace : cancelled;
    case "changeText":
      return before.frames[action.index].text === action.text ? trace : cancelled;
    case "changeColor":
    case "changeFont":
    case "changeMotion":
      return cancelled;
    case "changeTempo":
    case "changeBackground":
      return trace;
  }
}

function checkStep(before: EditorState, action: EditorAction, after: EditorState, trace: Trace, nextTrace: Trace) {
  const { frames, selectedIndex, mode } = after;
  if (frames.length < (mode === "sequence" ? 2 : 1) || frames.length > 6) {
    throw new Error(`${mode} で ${frames.length} コマ`);
  }
  if (frames.length !== nextTrace.frameIds.length) throw new Error("コマ数が想定と違う");
  if (!frames[selectedIndex]) throw new Error(`選択位置 ${selectedIndex} にコマがない`);

  const suggestion = action.type === "receiveSuggestion" && action.requestId === trace.lastRequestId && trace.targetId !== null
    ? action
    : null;
  const motion = action.type === "changeMotion" ? action.motion : suggestion?.motion ?? before.motion;
  if (after.motion !== motion) throw new Error(`動きの期待値は ${motion}、実際は ${after.motion}`);

  // コマを削除すると添字がずれるので、同じコマの操作前後を識別子で照合する。
  for (const [index, id] of nextTrace.frameIds.entries()) {
    const oldIndex = trace.frameIds.indexOf(id);
    if (oldIndex === -1) continue;
    const old = before.frames[oldIndex];
    const text = action.type === "changeText" && action.index === oldIndex ? action.text : old.text;
    if (frames[index].text !== text) throw new Error(`${index + 1}コマ目の文字が違う`);

    const selected = oldIndex === before.selectedIndex;
    const style = suggestion && id === trace.targetId ? suggestion : old;
    const color = selected && action.type === "changeColor" ? action.textColor : style.textColor;
    const font = selected && action.type === "changeFont" ? action.fontIndex : style.fontIndex;
    if (frames[index].textColor !== color || frames[index].fontIndex !== font) {
      throw new Error(`${index + 1}コマ目の書式が違う（期待値は ${color}、フォント ${font}）`);
    }
  }
}

// 共通の先頭部分は1回だけ実行し、途中の状態もすべて検査する。
function explore(state: EditorState, trace: Trace, path: EditorAction[]) {
  if (path.length === 5) return;
  for (const action of operations(state, trace.lastRequestId)) {
    path.push(action);
    const next = editorReducer(state, action);
    const nextTrace = follow(trace, state, action);
    checkStep(state, action, next, trace, nextTrace);
    explore(next, nextTrace, path);
    path.pop();
  }
}

it.each<[string, EditorState]>([
  ["初期状態", initial],
  ["同じ文字が隣り合う3コマ", sequence(["A", "B", "B"], 1)],
  ["上限の6コマ", sequence(["A", "B", "C", "D", "E", "F"], 5)],
])("%sから5手までの全操作で、コマ数・選択位置・文字と動き・提案先を守る", (_, state) => {
  const frameIds = state.frames.map(() => Symbol());
  const path: EditorAction[] = [];

  try {
    explore(state, { frameIds, lastRequestId: 0, targetId: null }, path);
  } catch (error) {
    const steps = path.map((action) => JSON.stringify(action)).join(" → ");
    throw new Error(`${steps}\n${String(error)}`, { cause: error });
  }
});
