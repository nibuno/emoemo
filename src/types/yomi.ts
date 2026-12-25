/** 学習した重み1つぶん。int8 の値に、行か列ごとの倍率 scale を掛けると元の値に戻る */
export interface YomiArray {
  name: string;
  shape: [rows: number, columns: number];
  /** scale が行ごと（0）か列ごと（1）か */
  axis: 0 | 1;
  scale: number[];
}

/** モデルのファイルの先頭にある JSON。tools/yomi/export.py が書き出す */
export interface YomiHeader {
  symbols: string[];
  readings: string[];
  /** 文字ごとの、読みの候補（readings の番号） */
  choices: number[][];
  arrays: YomiArray[];
  priorScale: number;
  biases: number[][];
  /** モデルが間違える単語の「表記:読み」を空白でつないだもの */
  exceptions: string;
}

export interface YomiReader {
  /** 漢字をカタカナの読みに置き換える。ほかの文字はそのまま残す。読めない漢字があれば null */
  read: (text: string) => string | null;
}
