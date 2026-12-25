/**
 * 入力した文字から、Slack の絵文字名（例: `ryoukai`）を作る。
 *
 * - かな・カナはローマ字にする。表記はキーボードで打つときの綴りに寄せる（りょうかい → ryoukai）
 * - 英字は小文字にする。全角の英数字は半角にする
 * - 空白・改行・記号は `_` にし、続いたら1つにまとめる。`-` と `_` はそのまま残す
 * - 長音「ー」は落とす（らーめん → ramen）
 * - 母音・や行の前の「ん」は nn にする（こんや → konnya）
 * - 漢字などローマ字にできない文字があれば null を返す。漢字は先に yomi.ts で読みに置き換える
 */

const MAX_NAME_LENGTH = 60;

const KANA: Readonly<Record<string, string>> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  だ: "da", ぢ: "di", づ: "du", で: "de", ど: "do",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", ゐ: "wi", ゑ: "we", を: "wo", ん: "n",
  ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o",
  ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa",
};

/** 2文字で1音になる組み合わせ。KANA より先に見る */
const KANA_PAIRS: Readonly<Record<string, string>> = {
  きゃ: "kya", きゅ: "kyu", きょ: "kyo", ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
  しゃ: "sha", しゅ: "shu", しょ: "sho", しぇ: "she",
  じゃ: "ja", じゅ: "ju", じょ: "jo", じぇ: "je",
  ちゃ: "cha", ちゅ: "chu", ちょ: "cho", ちぇ: "che",
  にゃ: "nya", にゅ: "nyu", にょ: "nyo", ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
  びゃ: "bya", びゅ: "byu", びょ: "byo", ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
  みゃ: "mya", みゅ: "myu", みょ: "myo", りゃ: "rya", りゅ: "ryu", りょ: "ryo",
  ふぁ: "fa", ふぃ: "fi", ふぇ: "fe", ふぉ: "fo",
  てぃ: "ti", でぃ: "di", とぅ: "tu", どぅ: "du", てゅ: "tyu", でゅ: "dyu",
  つぁ: "tsa", つぃ: "tsi", つぇ: "tse", つぉ: "tso", ふゅ: "fyu",
  うぃ: "wi", うぇ: "we", うぉ: "wo",
  ゔぁ: "va", ゔぃ: "vi", ゔぇ: "ve", ゔぉ: "vo",
};

const KATAKANA_START = 0x30a1; // ァ
const KATAKANA_END = 0x30f6; // ヶ
const KATAKANA_TO_HIRAGANA = 0x60;

function toHiragana(text: string): string {
  return Array.from(text, (char) => {
    const code = char.codePointAt(0) ?? 0;
    return code >= KATAKANA_START && code <= KATAKANA_END
      ? String.fromCodePoint(code - KATAKANA_TO_HIRAGANA)
      : char;
  }).join("");
}

/** かな1音ぶんを読む。読めなければ null */
function readKana(chars: string[], index: number): { romaji: string; length: number } | null {
  const pair = KANA_PAIRS[chars[index] + (chars[index + 1] ?? "")];
  if (pair) return { romaji: pair, length: 2 };
  const single = KANA[chars[index]];
  return single ? { romaji: single, length: 1 } : null;
}

/** 漢字などローマ字にできない文字があれば null */
function toRomaji(text: string): string | null {
  const chars = Array.from(toHiragana(text.normalize("NFKC").toLowerCase()));
  let result = "";
  let doubleNext = false;
  let index = 0;

  while (index < chars.length) {
    const char = chars[index];
    if (char === "っ") {
      doubleNext = true;
      index++;
      continue;
    }
    const kana = readKana(chars, index);
    if (kana) {
      // 促音は次の子音を重ねる。ち行だけは「tch」と書く（まっちゃ → matcha）
      const consonant = kana.romaji.startsWith("ch") ? "t" : kana.romaji[0];
      result += (doubleNext && !"aiueon".includes(consonant) ? consonant : "") + kana.romaji;
      index += kana.length;
      // 母音・や行の前の「ん」は nn にして、「こんや」と「こにゃ」を区別する
      if (kana.romaji === "n" && /^[aiueoy]/.test(readKana(chars, index)?.romaji ?? "")) result += "n";
    } else if (char === "ー") {
      index++;
    } else if (/[a-z0-9_-]/.test(char)) {
      result += char;
      index++;
    } else if (/[\p{L}]/u.test(char)) {
      return null;
    } else {
      result += "_";
      index++;
    }
    doubleNext = false;
  }
  return result;
}

/**
 * 名前欄の値から、保存に使う名前を決める。
 * 使える文字だけで書かれていれば、手で入れたとおりに使う（`_ok` や `a__b` も変えない）。
 */
export function emojiNameFromField(value: string): string | null {
  if (/^[a-z0-9_-]+$/.test(value)) return value.slice(0, MAX_NAME_LENGTH);
  return toEmojiName(value);
}

export function toEmojiName(text: string): string | null {
  const romaji = toRomaji(text);
  if (romaji === null) return null;
  const name = romaji
    .replace(/_+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "")
    .slice(0, MAX_NAME_LENGTH)
    .replace(/[_-]+$/, "");
  return name || null;
}
