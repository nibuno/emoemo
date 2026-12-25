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
  else if (hasText) note = "使える文字は英小文字、数字、_、-";

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2 select-none">
        絵文字の名前
      </label>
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
      {/* 文言の有無や長さで下がずれないよう、常に1行ぶんの高さにする */}
      <p id={noteId} className="mt-1 h-4 truncate text-xs text-gray-500 dark:text-gray-400">
        {note}
      </p>
      {/* 案内は入力のたびに変わるので読み上げず、読み込みを始めたことだけを伝える */}
      <p role="status" className="sr-only">
        {isLoading ? "漢字の読みを調べて、絵文字の名前に入れます" : ""}
      </p>
    </div>
  );
}

export default EmojiNameField;
