import type { YomiHeader, YomiReader } from "../types/yomi";

/**
 * 漢字の読みを推定する。学習のしかたは tools/yomi/README.md にある。
 *
 * 1. よく使うのにモデルが間違える単語は、例外辞書の読みを使う
 * 2. 残りの漢字は、前後3文字を見る小さな畳み込みネットワークが、候補から読みを選ぶ
 */

/**
 * 学習のとき、文の右側は「文字列の外」（番号 0）で埋めている。同じ条件にするため右端に足す数。
 * 幅3の畳み込みを3層重ねると3文字先まで見えるので、3つあれば足りる
 */
const RIGHT_PADDING = [0, 0, 0];

const HAN = /[\u3400-\u9fff々]/;

/** 漢字の字形だけを変える、目に見えない文字（異体字セレクタ）。読みは変わらないので取り除く */
const HAN_VARIATION = /(\p{Script=Han})[\ufe00-\ufe0f\u{e0100}-\u{e01ef}]+/gu;

/** 助詞と「です」「だ」の頭。例外の読みの終わりと同じ文字で始まっても、送りがなではなく次の言葉とみなす */
const PARTICLE = /^(?:[はがをにでとのもへやだねよな]|から|まで|しか|って)/;

/** 3文字以上続くカタカナは、送りがな（嬉シイ）ではなく次の言葉（嵐ライブ）とみなす */
const KATAKANA_WORD = /^[ァ-ヶー]{3}/;

interface Matrix {
  values: Float32Array;
  rows: number;
  columns: number;
}

/** 入力の1文字を、学習したときと同じ語彙にする（samples.py の symbol と揃える） */
function toSymbol(char: string): string {
  if (HAN.test(char) || /[ぁ-ゖー0-9]/.test(char)) return char;
  if (/[ァ-ヶ]/.test(char)) return String.fromCharCode(char.charCodeAt(0) - 0x60);
  return /[A-Za-z]/.test(char) ? "A" : ".";
}

/** 幅3の畳み込みと ReLU。両端の外側は 0 とみなす */
function convolve(input: Matrix, weight: Matrix, bias: number[]): Matrix {
  const { rows: length, columns: width } = input;
  const output = new Float32Array(length * weight.columns);
  for (let position = 0; position < length; position++) {
    const row = output.subarray(position * weight.columns, (position + 1) * weight.columns);
    row.set(bias);
    for (let offset = 0; offset < 3; offset++) {
      const source = position + offset - 1;
      if (source < 0 || source >= length) continue;
      for (let i = 0; i < width; i++) {
        const value = input.values[source * width + i];
        if (value === 0) continue;
        const start = (offset * width + i) * weight.columns;
        for (let j = 0; j < row.length; j++) row[j] += value * weight.values[start + j];
      }
    }
    for (let j = 0; j < row.length; j++) row[j] = Math.max(0, row[j]);
  }
  return { values: output, rows: length, columns: weight.columns };
}

function add(a: Matrix, b: Matrix): Matrix {
  return { ...a, values: a.values.map((value, i) => value + b.values[i]) };
}

/** 展開したモデルのファイルから、読みを推定する関数を作る */
export function createYomiReader(data: ArrayBuffer): YomiReader {
  const headerEnd = 4 + new DataView(data).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, headerEnd - 4))) as YomiHeader;

  let position = headerEnd;
  const matrices = header.arrays.map(({ shape: [rows, columns], axis, scale }): Matrix => {
    const packed = new Int8Array(data, position, rows * columns);
    position += packed.length;
    const values = Float32Array.from(packed, (value, i) =>
      value * scale[axis === 0 ? Math.floor(i / columns) : i % columns]);
    return { values, rows, columns };
  });
  const [embedding, conv1, conv2, conv3, project, readings] = matrices;
  const priors = new Int8Array(data, position);
  const priorStarts: number[] = [];
  let priorCount = 0;
  for (const choices of header.choices) {
    priorStarts.push(priorCount);
    priorCount += choices.length;
  }

  const symbolIds = new Map(header.symbols.map((symbol, i) => [symbol, i]));
  const exceptions = new Map(header.exceptions.split(" ").map((entry): [string, string] => {
    const [word, reading] = entry.split(":");
    return [word, reading];
  }));
  const longestException = Math.max(...Array.from(exceptions.keys(), (word) => word.length));

  function hiddenLayers(ids: number[]): Matrix {
    const size = embedding.columns;
    const values = new Float32Array(ids.length * size);
    ids.forEach((id, i) => values.set(embedding.values.subarray(id * size, (id + 1) * size), i * size));
    const first = convolve({ values, rows: ids.length, columns: size }, conv1, header.biases[0]);
    const second = add(first, convolve(first, conv2, header.biases[1]));
    return add(second, convolve(second, conv3, header.biases[2]));
  }

  function bestReading(hidden: Matrix, index: number, id: number): string | null {
    const query = new Float32Array(project.columns);
    for (let i = 0; i < hidden.columns; i++) {
      const value = hidden.values[index * hidden.columns + i];
      for (let j = 0; j < query.length; j++) query[j] += value * project.values[i * project.columns + j];
    }
    let best: string | null = null;
    let bestScore = -Infinity;
    header.choices[id].forEach((reading, k) => {
      let score = priors[priorStarts[id] + k] * header.priorScale;
      for (let j = 0; j < query.length; j++) score += query[j] * readings.values[reading * readings.columns + j];
      if (score > bestScore) {
        bestScore = score;
        best = header.readings[reading];
      }
    });
    return best;
  }

  /** モデルに読みの候補がない漢字。例外辞書を使わなければ読めない */
  function isUnreadable(char: string): boolean {
    return HAN.test(char) && !header.choices[symbolIds.get(char) ?? 1]?.length;
  }

  /**
   * 例外の単語を、前後の文字から見て使ってよいか。
   * 隣に漢字や送りがながあれば、別の言葉の一部かもしれない（食 と 食べる、大好 と 大好き、生も と 先生も）
   */
  function canUseException(word: string[], before: string, after: string): boolean {
    // 「堂々」のような繰り返しは、長い言葉の中でも読みが変わりにくい
    if (word.some(isUnreadable) || (word.length > 1 && word[word.length - 1] === "々")) return true;
    if (HAN.test(before) || HAN.test(after.charAt(0))) return false;
    if (word.length === 1) return !/[ぁ-ゖ]/.test(before) && (!/^[ぁ-ゖァ-ヶ]/.test(after) || KATAKANA_WORD.test(after));
    if (PARTICLE.test(after) || KATAKANA_WORD.test(after)) return true;
    // 「大好＝ダイスキ」に「き」が続くように、読みの終わりが重なるなら送りがな
    const next = toSymbol(after.charAt(0));
    const last = toSymbol((exceptions.get(word.join("")) ?? "").slice(-1));
    return next !== last;
  }

  /** index から始まる、いちばん長い例外の単語 */
  function findException(chars: string[], index: number): string | null {
    for (let length = Math.min(longestException, chars.length - index); length > 0; length--) {
      const word = chars.slice(index, index + length);
      if (exceptions.has(word.join("")) && canUseException(word, chars[index - 1] ?? "", chars.slice(index + length, index + length + 3).join(""))) return word.join("");
    }
    return null;
  }

  function read(text: string): string | null {
    const chars = Array.from(text.normalize("NFKC").replace(HAN_VARIATION, "$1"));
    if (!chars.some((char) => /\p{Script=Han}/u.test(char))) return chars.join("");
    const ids = chars.map((char) => symbolIds.get(toSymbol(char)) ?? 1);
    const hidden = hiddenLayers([...ids, ...RIGHT_PADDING]);
    let result = "";
    for (let index = 0; index < chars.length;) {
      const word = findException(chars, index);
      if (word) {
        result += exceptions.get(word);
        index += Array.from(word).length;
        continue;
      }
      const char = chars[index];
      if (/\p{Script=Han}/u.test(char)) {
        const reading = bestReading(hidden, index, ids[index]);
        if (reading === null) return null;
        result += reading;
      } else {
        result += char;
      }
      index++;
    }
    return result;
  }

  return { read };
}
