import { useId } from "react";

interface EmojiNameFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** 保存するファイル名。名前がローマ字になっていなければ null */
  fileName: string | null;
  /** 元のテキストが空なら案内を出さない */
  hasText: boolean;
  /** 漢字の読みを調べる準備をしている間は true */
  isLoading: boolean;
}

/** Slack に登録するときの絵文字名。ダウンロードするファイル名にも使う */
function EmojiNameField({ value, onChange, fileName, hasText, isLoading }: EmojiNameFieldProps) {
  const inputId = useId();
  const noteId = useId();
  let note = "";
  if (fileName) note = `ファイル名 ${fileName}`;
  else if (isLoading) note = "漢字の読みを調べています";
  else if (hasText) note = "英小文字・数字・_・- のみ";

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <label htmlFor={inputId} className="shrink-0 text-sm font-bold text-gray-700 dark:text-gray-300 select-none">
          絵文字の名前
        </label>
        <p id={noteId} className="truncate text-xs text-gray-500 dark:text-gray-400">
          {note}
        </p>
      </div>
      <input
        id={inputId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="ローマ字で入力"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-describedby={noteId}
        className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm bg-white text-gray-900
          dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100
          focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent"
      />
    </div>
  );
}

export default EmojiNameField;
