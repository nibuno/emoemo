import { useEffect, useMemo, useState } from "react";
import type { YomiReader } from "../types/yomi";
import { toEmojiName } from "../utils/emojiName";
import { loadYomiReader } from "../utils/loadYomi";

/**
 * 名前を作るのに使う、先頭からの文字数。名前は60文字までなので、これより後ろは名前に出ない。
 * 長い文章を貼り付けても、読みの計算で画面が止まらないようにする
 */
const MAX_SOURCE_LENGTH = 200;

interface SuggestedName {
  /** テキストから作った名前。作れなければ空 */
  name: string;
  /** 漢字の読みのモデルを読み込んでいる間は true */
  isLoading: boolean;
}

/** テキストから絵文字の名前を作る。漢字があるときだけ、読みのモデルを読み込んで使う */
export function useEmojiName(text: string): SuggestedName {
  // ㊗ や ㈱ も漢字として読めるよう、読みのモデルと同じ形に揃えてから調べる
  const source = useMemo(
    () => Array.from(text.normalize("NFKC")).slice(0, MAX_SOURCE_LENGTH).join(""),
    [text],
  );
  const hasKanji = /\p{Script=Han}/u.test(source);
  const [reader, setReader] = useState<YomiReader | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!hasKanji || reader) return;
    let cancelled = false;
    loadYomiReader().then(
      (loaded) => { if (!cancelled) setReader(loaded); },
      // 名前は手でも入れられるので、エラーは出さない。テキストが変わったら読み込み直す
      () => { if (!cancelled) setHasFailed(true); },
    );
    return () => {
      cancelled = true;
      setHasFailed(false);
    };
    // 後ろのほうだけを直して source が変わらないときも、読み込みをやり直せるよう text で見る
  }, [hasKanji, reader, text]);

  return useMemo(() => {
    const kana = hasKanji ? reader?.read(source) ?? null : source;
    return {
      name: (kana !== null && toEmojiName(kana)) || "",
      isLoading: hasKanji && !reader && !hasFailed,
    };
  }, [hasFailed, hasKanji, reader, source]);
}
