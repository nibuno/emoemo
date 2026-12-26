import { describe, expect, it } from "vitest";
import type { EditorAction, EditorState } from "../types/editor";
import { createEditorState, editorReducer } from "./editorReducer";

const first = { text: "あ", textColor: "#000000", fontIndex: 0 };
const second = { text: "い", textColor: "#EF4444", fontIndex: 1 };
const third = { text: "う", textColor: "#0E9F6E", fontIndex: 2 };
const sequence: EditorState = {
  mode: "sequence", motion: "shake", frames: [first, second, third],
  selectedIndex: 1, tempoIndex: 1, background: "white", pendingSuggestion: null,
};

it("背景だけを引き継いで、空のひとことから始める", () => {
  expect(createEditorState("transparent")).toEqual({
    mode: "text", motion: "bounce", frames: [{ text: "", textColor: "#000000", fontIndex: 0 }],
    selectedIndex: 0, tempoIndex: 1, background: "transparent", pendingSuggestion: null,
  });
});

describe("つくり方とコマ", () => {
  it("1コマからコマ送りにすると、先頭の書式で空の2コマ目を用意する", () => {
    const state = { ...createEditorState("white"), frames: [second] };

    const next = editorReducer(state, { type: "changeMode", mode: "sequence" });

    expect(next.mode).toBe("sequence");
    expect(next.frames).toEqual([second, { text: "", textColor: "#EF4444", fontIndex: 1 }]);
    expect(next.selectedIndex).toBe(0);
  });

  it.each(["text", "motion", "sequence"] as const)("%s を選ぶと先頭に戻り、コマと動きは残る", (mode) => {
    const next = editorReducer(sequence, { type: "changeMode", mode });

    expect(next).toEqual({ ...sequence, mode, selectedIndex: 0 });
    expect(next.frames).toBe(sequence.frames);
  });

  it("先頭を選択中に同じつくり方を押すと、待ちがあるときだけ状態が変わる", () => {
    const state = createEditorState("white");
    const waiting = editorReducer(state, { type: "requestSuggestion", requestId: 1 });
    const action: EditorAction = { type: "changeMode", mode: "text" };

    expect(editorReducer(state, action)).toBe(state);
    expect(editorReducer(waiting, action)).toEqual(state);
  });

  it("選択位置にかかわらず末尾の書式で空のコマを足し、そのコマを選ぶ", () => {
    const next = editorReducer(sequence, { type: "addFrame" });

    expect(next.frames).toEqual([first, second, third, { text: "", textColor: "#0E9F6E", fontIndex: 2 }]);
    expect(next.selectedIndex).toBe(3);
  });

  it.each([
    ["選択より前", 1, 0, [second, third], 0],
    ["選択より後", 1, 2, [first, second], 1],
    ["選択中の中間", 1, 1, [first, third], 1],
    ["選択中の末尾", 2, 2, [first, second], 1],
  ] as const)("%sを削除した後の選択位置を補正する", (_, selectedIndex, index, frames, expectedIndex) => {
    const state = { ...sequence, selectedIndex };

    const next = editorReducer(state, { type: "deleteFrame", index });

    expect(next.frames).toEqual(frames);
    expect(next.selectedIndex).toBe(expectedIndex);
  });

  it("選択を変えてもコマは作り直さない", () => {
    const next = editorReducer(sequence, { type: "selectFrame", index: 2 });

    expect(next.selectedIndex).toBe(2);
    expect(next.frames).toBe(sequence.frames);
  });
});

describe("編集", () => {
  it("指定したコマの文字だけを変える", () => {
    const next = editorReducer(sequence, { type: "changeText", index: 2, text: "え" });

    expect(next.frames).toEqual([first, second, { ...third, text: "え" }]);
    expect(next.frames[1]).toBe(second);
  });

  it("選択中のコマの色だけを変える", () => {
    const next = editorReducer(sequence, { type: "changeColor", textColor: "#3573E6" });

    expect(next.frames).toEqual([first, { ...second, textColor: "#3573E6" }, third]);
  });

  it("選択中のコマのフォントだけを変える", () => {
    const next = editorReducer(sequence, { type: "changeFont", fontIndex: 4 });

    expect(next.frames).toEqual([first, { ...second, fontIndex: 4 }, third]);
  });

  it("動きを選んでもコマは作り直さない", () => {
    const next = editorReducer(sequence, { type: "changeMotion", motion: "spin" });

    expect(next.motion).toBe("spin");
    expect(next.frames).toBe(sequence.frames);
  });

  it.each<EditorAction>([
    { type: "selectFrame", index: 1 },
    { type: "selectFrame", index: 3 },
    { type: "changeText", index: 1, text: "い" },
    { type: "changeColor", textColor: "#EF4444" },
    { type: "changeFont", fontIndex: 1 },
    { type: "changeMotion", motion: "shake" },
    { type: "changeTempo", tempoIndex: 1 },
    { type: "changeBackground", background: "white" },
    { type: "deleteFrame", index: -1 },
  ])("変化がない $type は同じ状態を返す", (action) => {
    expect(editorReducer(sequence, action)).toBe(sequence);
  });
});

describe("おまかせ", () => {
  const request: EditorAction = { type: "requestSuggestion", requestId: 7 };
  const reply: EditorAction = { type: "receiveSuggestion", requestId: 7, textColor: "#3573E6", fontIndex: 3 };
  const waiting = editorReducer(sequence, request);

  it("頼んだ時点の選択位置と要求番号を覚える", () => {
    expect(waiting.pendingSuggestion).toEqual({ requestId: 7, index: 1 });
    expect(waiting.frames).toBe(sequence.frames);
  });

  it("待っていた提案を該当コマだけに付け、動きの指定がなければ元の動きを残す", () => {
    const next = editorReducer(waiting, reply);

    expect(next.frames).toEqual([first, { text: "い", textColor: "#3573E6", fontIndex: 3 }, third]);
    expect(next.motion).toBe("shake");
    expect(next.pendingSuggestion).toBeNull();
    expect(editorReducer(next, reply)).toBe(next);
  });

  it("書式が同じならコマは作り直さず、提案された動きを適用する", () => {
    const state = editorReducer({ ...sequence, mode: "motion", selectedIndex: 0 }, request);

    const next = editorReducer(state, { ...reply, textColor: "#000000", fontIndex: 0, motion: "bow" });

    expect(next.motion).toBe("bow");
    expect(next.frames).toBe(state.frames);
    expect(next.pendingSuggestion).toBeNull();
  });

  it("失敗したら待ちだけを消す", () => {
    const next = editorReducer(waiting, { type: "failSuggestion", requestId: 7 });

    expect(next).toEqual(sequence);
    expect(editorReducer(next, reply)).toBe(next);
  });

  it("前の要求の成功や失敗は新しい待ちに影響しない", () => {
    const next = editorReducer(waiting, { type: "requestSuggestion", requestId: 8 });

    expect(next.pendingSuggestion).toEqual({ requestId: 8, index: 1 });
    expect(editorReducer(next, reply)).toBe(next);
    expect(editorReducer(next, { type: "failSuggestion", requestId: 7 })).toBe(next);
  });

  it("対象を削除して同じ位置に同じ文字が残っても、隣のコマには提案を付けない", () => {
    const neighbor = { ...third, text: second.text };
    const state = editorReducer({ ...sequence, frames: [first, second, neighbor] }, request);

    const deleted = editorReducer(state, { type: "deleteFrame", index: 1 });
    const next = editorReducer(deleted, reply);

    expect(next.selectedIndex).toBe(1);
    expect(next.frames[1]).toBe(neighbor);
  });

  it.each<EditorAction>([
    { type: "changeMode", mode: "text" },
    { type: "addFrame" },
    { type: "deleteFrame", index: 1 },
    { type: "deleteFrame", index: 2 },
    { type: "selectFrame", index: 0 },
    { type: "changeText", index: 1, text: "え" },
    { type: "changeColor", textColor: "#000000" },
    { type: "changeFont", fontIndex: 2 },
    { type: "changeMotion", motion: "bow" },
  ])("$type で待ちを消し、遅れて届いた提案を無視する", (action) => {
    const next = editorReducer(waiting, action);

    expect(next.pendingSuggestion).toBeNull();
    expect(editorReducer(next, reply)).toBe(next);
  });

  it.each<EditorAction>([
    { type: "changeColor", textColor: "#EF4444" },
    { type: "changeFont", fontIndex: 1 },
    { type: "changeMotion", motion: "shake" },
  ])("$type で同じものを手で選び直しても待ちだけは消す", (action) => {
    const next = editorReducer(waiting, action);

    expect(next).toEqual(sequence);
    expect(next.frames).toBe(sequence.frames);
  });

  it("背景とテンポを変えても待ちを保つ", () => {
    const dark = editorReducer(waiting, { type: "changeBackground", background: "dark" });

    const next = editorReducer(dark, { type: "changeTempo", tempoIndex: 2 });

    expect(next).toEqual({ ...waiting, background: "dark", tempoIndex: 2 });
    expect(next.frames).toBe(sequence.frames);
  });

  it.each<[string, EditorState, EditorAction]>([
    ["上限で追加", { ...waiting, frames: [first, second, third, first, second, third] }, { type: "addFrame" }],
    ["下限で削除", { ...waiting, frames: [first, second] }, { type: "deleteFrame", index: 1 }],
    ["同じコマを選択", waiting, { type: "selectFrame", index: 1 }],
    ["同じ文字を入力", waiting, { type: "changeText", index: 1, text: "い" }],
  ])("%sしても待ちを含めて状態を変えない", (_, state, action) => {
    expect(editorReducer(state, action)).toBe(state);
  });
});
