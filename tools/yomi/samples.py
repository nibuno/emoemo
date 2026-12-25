"""単語をつないで、絵文字に入れるような短い文字列の学習例を作る。

    python samples.py <prepare.py の出力先> <作る数>
"""

import pickle
import random
import sys
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path

import numpy as np

from prepare import HAN, KANA_ONLY, align

LENGTH = 14
RIGHT_PADDING = 3  # 右端の「文字列の外」。いちばん長い例にも入るよう、LENGTH とは別に足す（yomi.ts と揃える）
MAX_CANDIDATES = 24
MIN_COUNT = 12  # これより少ない文字と読みは覚えさせない
TEMPERATURE = 2500  # 辞書のコストを出やすさに変える温度。大きいほど珍しい単語も学ぶ
PARTICLES = "は が を に で と の も へ や から まで です でした だ だね じゃん かも って よ ね な なう した する して します しました しよう できた".split()
AFTER_FORM = {
    "連用形-促音便": ["た", "て", "てる", "たら", "てます"],
    "連用形-撥音便": ["だ", "で", "でる", "だら"],
    "連用形-イ音便": ["た", "て", "てる", "てます"],
    "連用形-一般": ["ます", "たい", "ました", "ません", "そう", "た", "て", "てる", ""],
    "未然形-一般": ["ない", "なかった", "ないで"],
    "仮定形-一般": ["ば"],
    "語幹-一般": ["そう", "すぎ", ""],
}
Piece = list[tuple[str, str]]  # (文字, その文字の読み)


def symbol(char: str) -> str:
    """入力の1文字をネットワークの語彙にする。英字と記号はそれぞれ1種類にまとめる。"""
    if HAN.match(char) or "ぁ" <= char <= "ゖ" or char == "ー" or char.isdigit():
        return char
    if "ァ" <= char <= "ヶ":
        return chr(ord(char) - 0x60)
    return "A" if char.isascii() and char.isalpha() else "."


class Sampler:
    def __init__(self, data: dict, corpus: dict) -> None:
        self.aligned, self.probs = data["aligned"], data["probs"]
        self.pieces = corpus["pieces"]
        counts = corpus["counts"]
        self.sentences: list[Piece] = []
        groups: dict[str, list[tuple[Piece, str]]] = defaultdict(list)
        weights: dict[str, list[float]] = defaultdict(list)
        for (surface, reading, pos, form), cost in data["dictionary"].items():
            path = data["aligned"].get((surface, reading))
            if path is None:
                continue
            if "接尾辞" in pos:
                group = "suffix"
            elif "接頭辞" in pos:
                group = "prefix"
            elif "助数詞" in pos:
                group = "counter"
            elif form in AFTER_FORM:
                group = "inflected"
            elif pos.startswith("名詞-普通名詞") and len(surface) >= 2:
                group = "noun"
            else:
                group = "other"
            penalty = 2000 if "固有名詞" in pos else 0
            groups[group].append((list(zip(surface, path)), form))
            # 辞書のコストだけでは珍しい言葉まで多く選ばれるので、文章に出てきた回数も見る
            frequency = (counts.get((surface, reading), 0) + 0.1) ** 0.5
            weights[group].append(float(np.exp(-(max(cost, 4500) + penalty - 4500) / TEMPERATURE)) * frequency)
        self.groups = groups
        self.cumulative = {g: np.cumsum(w).tolist() for g, w in weights.items()}
        for sentence in data["sentences"]:
            piece: Piece = []
            for surface, reading in sentence:
                path = data["aligned"].get((surface, reading)) if HAN.match(surface[0]) else None
                piece += zip(surface, path) if path else [(c, "?") for c in surface]
            self.sentences.append(piece)

    def label(self, surface: str, reading: str) -> Piece:
        """単語を1文字ずつの読みに分ける。分けられないときは、その読みを学習に使わない。"""
        if not HAN.search(surface):
            return [(c, "") for c in surface]
        if not KANA_ONLY.match(reading):  # 解析器は、読めない漢字をそのまま返すことがある
            return [(c, "?") for c in surface]
        if (surface, reading) not in self.aligned:
            self.aligned[surface, reading] = align(surface, reading, self.probs)
        path = self.aligned[surface, reading]
        return list(zip(surface, path)) if path else [(c, "?") for c in surface]

    def word(self, group: str) -> tuple[Piece, str]:
        return random.choices(self.groups[group], cum_weights=self.cumulative[group])[0]

    def base(self) -> Piece:
        group = random.choices(["noun", "other", "inflected"], weights=[45, 25, 30])[0]
        piece, form = self.word(group)
        if group != "inflected":
            return piece
        return piece + [(c, "") for c in random.choice(AFTER_FORM[form])]

    def sample(self) -> Piece:
        if random.random() < 0.5:
            return [pair for word in random.choice(self.pieces) for pair in self.label(*word)]
        kind = random.random()
        if kind < 0.45:
            return self.base()
        if kind < 0.57:
            return self.word("noun")[0] + self.word("noun")[0]
        if kind < 0.67:
            return self.word("noun")[0] + self.word("suffix")[0]
        if kind < 0.71:
            return self.word("prefix")[0] + self.word("noun")[0]
        if kind < 0.74:
            return [(random.choice("0123456789一二三四五六七八九十"), "?")] + self.word("counter")[0]
        if kind < 0.88:
            left = [(c, "") for c in random.choice([*PARTICLES, "A", "!", ""])]
            right = [(c, "") for c in random.choice([*PARTICLES, "A", "!", "ー"])]
            return left + self.base() + right
        sentence = random.choice(self.sentences)
        start = random.randrange(max(1, len(sentence) - LENGTH + 1))
        return sentence[start : start + LENGTH]


def _worker(job: tuple[Path, int, int]) -> list[Piece]:
    folder, count, seed = job
    random.seed(seed)
    sampler = Sampler(*(pickle.loads((folder / name).read_bytes()) for name in ("aligned.pkl", "corpus.pkl")))
    return [piece for piece in (sampler.sample() for _ in range(count)) if len(piece) <= LENGTH]


def main() -> None:
    folder, total = Path(sys.argv[1]), int(sys.argv[2])
    with Pool(4) as pool:
        pieces = [p for part in pool.map(_worker, [(folder, total // 4, seed) for seed in range(4)]) for p in part]

    counts: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    symbols: dict[str, int] = defaultdict(int)
    for piece in pieces:
        for char, reading in piece:
            symbols[symbol(char)] += 1
            if HAN.match(char) and reading != "?":
                counts[symbol(char)][reading] += 1
    # 0 は文字列の外、1 は学習データに出てこない文字
    vocabulary = ["", "?", *sorted(s for s, n in symbols.items() if n >= MIN_COUNT)]
    ids = {s: i for i, s in enumerate(vocabulary)}
    candidates = {
        char: [r for r, n in sorted(found.items(), key=lambda x: -x[1]) if n >= MIN_COUNT][:MAX_CANDIDATES]
        for char, found in counts.items()
        if char in ids
    }
    readings = sorted({r for found in candidates.values() for r in found})

    width = LENGTH + RIGHT_PADDING
    inputs = np.zeros((len(pieces), width), np.int16)
    targets = np.full((len(pieces), width), -1, np.int8)
    for row, piece in enumerate(pieces):
        for column, (char, reading) in enumerate(piece):
            key = symbol(char)
            inputs[row, column] = ids.get(key, 1)
            if reading in candidates.get(key, ()):
                targets[row, column] = candidates[key].index(reading)
    np.savez(folder / "samples.npz", inputs=inputs, targets=targets)
    (folder / "vocabulary.pkl").write_bytes(pickle.dumps((vocabulary, readings, candidates)))
    print("samples", len(pieces), "symbols", len(vocabulary), "readings", len(readings),
          "candidates", sum(map(len, candidates.values())))


if __name__ == "__main__":
    main()
