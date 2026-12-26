import { useId, type ReactNode } from "react";
import Button from "./Button";

interface TextInputProps {
  children?: ReactNode;
  text: string;
  onTextChange: (text: string) => void;
  onSurprise: () => void;
  surpriseLoading: boolean;
  surpriseError: string | null;
  surpriseReason: string | null;
  /** GIFモードではコマ側で入力するので、テキスト欄を出さない */
  showTextInput?: boolean;
}

function TextInput({
  text,
  onTextChange,
  children,
  onSurprise,
  surpriseLoading,
  surpriseError,
  surpriseReason,
  showTextInput = true,
}: TextInputProps) {
  const textId = useId();
  const surpriseDisabled = !text.trim() || surpriseLoading;

  return (
    <div>
      {showTextInput && (
        <>
          <label htmlFor={textId} className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2 select-none">
            テキスト
          </label>
          {/* PC 幅では、右カラム（完成形・名前・ダウンロード）と下端が揃う高さまで広げる */}
          <textarea
            id={textId}
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder={"テキストを\n入力してね"}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm bg-white text-gray-900
              dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100
              focus:ring-2 focus:ring-gray-400 dark:focus:ring-gray-500 focus:border-transparent
              resize-none lg:h-36"
          />
          {children}
        </>
      )}

      <Button
        variant="secondary"
        fullWidth
        onClick={onSurprise}
        disabled={surpriseDisabled}
        className={showTextInput ? "mt-2" : ""}
      >
        {surpriseLoading ? (
          <>
            <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
              <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
            </svg>
            考え中...
          </>
        ) : (
          <>🎲 AIにおまかせ</>
        )}
      </Button>
      {surpriseError && (
        <p className="mt-1 text-xs text-red-600 dark:text-red-400">{surpriseError}</p>
      )}
      {!surpriseError && surpriseReason && (
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">💭 {surpriseReason}</p>
      )}
    </div>
  );
}

export default TextInput;
