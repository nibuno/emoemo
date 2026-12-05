import { useEffect, useRef } from "react";
import type { GifFrame } from "../types/gif";
import Button from "./Button";
import { MAX_GIF_FRAMES } from "../constants";

interface GifFramesProps {
  frames: GifFrame[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  onTextChange: (index: number, text: string) => void;
  onAdd: () => void;
  onDelete: (index: number) => void;
}

function FrameTextArea({
  value,
  index,
  isSelected,
  onSelect,
  onChange,
}: {
  value: string;
  index: number;
  isSelected: boolean;
  onSelect: () => void;
  onChange: (text: string) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 96)}px`;
    textarea.style.overflowY = textarea.scrollHeight > 96 ? "auto" : "hidden";
  }, [value]);

  return (
    <div
      className={`min-w-0 flex flex-1 items-start gap-2 rounded-xl border px-3 py-2 transition-colors ${
        isSelected
          ? "border-gray-900 bg-gray-50 dark:border-gray-100 dark:bg-gray-900"
          : "border-gray-200 hover:border-gray-400 dark:border-gray-700 dark:hover:border-gray-500"
      }`}
    >
      <span className="pt-0.5 text-xs font-bold text-gray-400">{index + 1}</span>
      <textarea
        ref={textareaRef}
        value={value}
        rows={1}
        onFocus={onSelect}
        onClick={onSelect}
        onChange={(event) => onChange(event.target.value)}
        placeholder="テキストを入力"
        aria-label={`${index + 1}コマ目のテキスト`}
        className="min-h-5 min-w-0 flex-1 resize-none bg-transparent text-sm leading-5 text-gray-900 outline-none placeholder:text-gray-400 dark:text-gray-100 dark:placeholder:text-gray-400"
      />
    </div>
  );
}

function GifFrames({
  frames,
  selectedIndex,
  onSelect,
  onTextChange,
  onAdd,
  onDelete,
}: GifFramesProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const focusIndexAfterDelete = useRef<number | null>(null);

  // 削除したボタンは消えるので、フォーカスを同じ位置のコマ（末尾なら一つ前）の入力欄へ移す。
  // 移さないと body に落ちるか、key が index なので次のコマの削除ボタンに残ってしまう
  useEffect(() => {
    const index = focusIndexAfterDelete.current;
    if (index === null) return;
    focusIndexAfterDelete.current = null;
    const textareas = listRef.current?.querySelectorAll("textarea");
    textareas?.[Math.min(index, textareas.length - 1)]?.focus();
  }, [frames.length]);

  const handleDelete = (index: number) => {
    focusIndexAfterDelete.current = index;
    onDelete(index);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold text-gray-700 dark:text-gray-300 select-none">コマ</span>
          <span className="text-xs text-gray-500 dark:text-gray-400">{frames.length} / {MAX_GIF_FRAMES}</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onAdd}
          disabled={frames.length >= MAX_GIF_FRAMES}
        >
          ＋ 追加
        </Button>
      </div>
      <ol ref={listRef} className="flex flex-col gap-2">
        {frames.map((frame, index) => (
          <li key={index} className="flex items-center gap-1.5">
            <FrameTextArea
              value={frame.text}
              index={index}
              isSelected={selectedIndex === index}
              onSelect={() => onSelect(index)}
              onChange={(text) => onTextChange(index, text)}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleDelete(index)}
              disabled={frames.length <= 2}
              aria-label={`${index + 1}コマ目を削除`}
            >
              ×
            </Button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default GifFrames;
