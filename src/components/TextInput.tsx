import Button from "./Button";

interface TextInputProps {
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
  onSurprise,
  surpriseLoading,
  surpriseError,
  surpriseReason,
  showTextInput = true,
}: TextInputProps) {
  const surpriseDisabled = !text.trim() || surpriseLoading;

  return (
    <div>
      {showTextInput && (
        <>
          <label className="block text-sm font-bold text-gray-700 mb-2 select-none">
            テキスト
          </label>
          <textarea
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder={"テキストを\n入力してね"}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm
              focus:ring-2 focus:ring-gray-400 focus:border-transparent
              resize-none"
          />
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
          <>🎲 おまかせ</>
        )}
      </Button>
      <p className="mt-1 text-xs text-gray-500">
        入力した文字をAIに送って、フォントと色を選びます。{" "}
        <a href="./privacy.html#input-text" className="underline">くわしく</a>
      </p>
      {surpriseError && (
        <p className="mt-1 text-xs text-red-600">{surpriseError}</p>
      )}
      {!surpriseError && surpriseReason && (
        <p className="mt-1 text-xs text-gray-500">💭 {surpriseReason}</p>
      )}
    </div>
  );
}

export default TextInput;
