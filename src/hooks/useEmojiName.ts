import { useEffect, useMemo, useState } from "react";
import type { YomiReader } from "../types/yomi";
import { toEmojiName } from "../utils/emojiName";
import { loadYomiReader } from "../utils/loadYomi";

interface SuggestedName {
  /** テキストから作った名前。作れなければ空 */
  name: string;
  /** 漢字の読みのモデルを読み込んでいる間は true */
  isLoading: boolean;
}

/** テキストから絵文字の名前を作る。漢字があるときだけ、読みのモデルを読み込んで使う */
export function useEmojiName(text: string): SuggestedName {
  const hasKanji = /\p{Script=Han}/u.test(text);
  const [reader, setReader] = useState<YomiReader | null>(null);
  const [failedText, setFailedText] = useState<string | null>(null);

  useEffect(() => {
    if (!hasKanji || reader) return;
    let cancelled = false;
    loadYomiReader().then(
      (loaded) => { if (!cancelled) setReader(loaded); },
      // 名前は手でも入れられるので、エラーは出さない。テキストが変わったら読み込み直す
      () => { if (!cancelled) setFailedText(text); },
    );
    return () => { cancelled = true; };
  }, [hasKanji, reader, text]);

  return useMemo(() => {
    const kana = hasKanji ? reader?.read(text) ?? null : text;
    return {
      name: (kana !== null && toEmojiName(kana)) || "",
      isLoading: hasKanji && !reader && failedText !== text,
    };
  }, [failedText, hasKanji, reader, text]);
}
