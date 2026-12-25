"""単語と読みの辞書を、1文字ごとの読みに分解して学習データを作る。

確認=カクニン のような組だけからは、どの文字がどの音を担うかは分からない。
そこで EM アルゴリズムで P(読みの断片 | 漢字) を推定し、もっともらしい分け方を選ぶ。

    python prepare.py <SudachiDict の CSV があるフォルダ> <ROHAN4600 の transcript> <出力先>
"""

import csv
import math
import pickle
import re
import sys
import unicodedata
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path

MAX_SEGMENT = 5  # 漢字1文字が担う読みの最大の長さ（承る = ウケタマワ+ル）
SKIP = 1e-6  # 読みを持たない文字（今日 = キョウ+無音）を選ぶ確率。ほかに分け方がないときだけ使う
HAN = re.compile(r"[\u3400-\u9fff々]")
KANA_ONLY = re.compile(r"[ァ-ヶー]+$")
TARGET = re.compile(r"[\u3400-\u9fff々ぁ-ゖァ-ヶー]+$")
NOT_INITIAL = set("ァィゥェォャュョヮーッン")  # 1文字の読みがこの音から始まることはない
MAX_COST = 20000
MAX_PROPER_NOUN_COST = 8000  # 数の多い珍しい人名・地名に、分け方の推定が引っ張られないようにする
DROPPED_FORMS = ("融合", "已然形", "補助")

Pairs = dict[str, dict[str, float]]


def katakana(text: str) -> str:
    return "".join(chr(ord(c) + 0x60) if "ぁ" <= c <= "ゖ" else c for c in text)


def align(surface: str, reading: str, probs: Pairs | None) -> list[str] | None:
    """surface の各文字に reading を左から順に割り当てる。割り当てられなければ None。"""
    states: dict[int, tuple[float, list[str]]] = {0: (0.0, [])}
    for index, char in enumerate(surface):
        following: dict[int, tuple[float, list[str]]] = {}
        for start, (score, path) in states.items():
            if not HAN.match(char):
                options = [katakana(char)] if reading.startswith(katakana(char), start) else []
            else:
                options = [reading[start:end] for end in range(start + 1, min(len(reading), start + MAX_SEGMENT) + 1)]
                if index > 0:
                    options.append("")
            for option in options:
                end = start + len(option)
                if len(reading) - end > MAX_SEGMENT * (len(surface) - index - 1):
                    continue
                if option and HAN.match(char) and option[0] in NOT_INITIAL:
                    continue
                if not HAN.match(char):
                    p = 1.0
                elif not option:
                    p = SKIP
                elif probs is None:
                    p = 0.1 if len(option) <= 2 else 0.02  # 音読みの多くは2文字以下
                else:
                    p = probs.get(char, {}).get(option, 0.0) + 1e-5 * 0.3 ** len(option)
                candidate = score + math.log(p)
                if end not in following or candidate > following[end][0]:
                    following[end] = (candidate, [*path, option])
        states = following
    return states[len(reading)][1] if len(reading) in states else None


def _align_all(job: tuple[list[tuple[str, str]], Pairs | None]) -> list[list[str] | None]:
    return [align(surface, reading, job[1]) for surface, reading in job[0]]


def align_parallel(pool: Pool, words: list[tuple[str, str]], probs: Pairs | None) -> list[list[str] | None]:
    size = len(words) // 16 + 1
    jobs = [(words[i : i + size], probs) for i in range(0, len(words), size)]
    return [path for chunk in pool.map(_align_all, jobs) for path in chunk]


def estimate(words: list[tuple[str, str]], paths: list[list[str] | None]) -> Pairs:
    counts: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for (surface, _), path in zip(words, paths):
        for char, segment in zip(surface, path or []):
            if HAN.match(char) and segment:
                counts[char][segment] += 1
    return {c: {s: n / sum(d.values()) for s, n in d.items()} for c, d in counts.items()}


def read_dictionary(folder: Path) -> dict[tuple[str, str, str, str], int]:
    """(表記, 読み, 品詞, 活用形) → コスト。コストは小さいほどよく使われる。"""
    words: dict[tuple[str, str, str, str], int] = {}
    for name in ("small_lex.csv", "core_lex.csv"):
        with open(folder / name, encoding="utf-8", newline="") as file:
            for row in csv.reader(file):
                surface, reading = unicodedata.normalize("NFKC", row[4]), row[11]
                if not (len(surface) <= 8 and TARGET.match(surface) and HAN.search(surface)):
                    continue
                if row[1] == "-1" or not KANA_ONLY.match(reading):
                    continue
                pos = "-".join(row[5:9])
                limit = MAX_PROPER_NOUN_COST if "固有名詞" in pos else MAX_COST
                if int(row[3]) > limit or any(form in row[10] for form in DROPPED_FORMS):
                    continue
                key = (surface, reading, pos, row[10])
                words[key] = min(words.get(key, 99999), int(row[3]))
    return words


def read_rohan(path: Path) -> list[list[tuple[str, str]]]:
    """「流(なが)し斬(ぎ)り」のルビを (流, ナガ) (し, シ) … に分ける。"""
    sentences = []
    for line in path.read_text(encoding="utf-8").splitlines():
        text = unicodedata.normalize("NFKC", line.split(":", 1)[1])
        text = text[: text.rindex(",")]
        parts: list[tuple[str, str]] = []
        for match in re.finditer(r"([\u3400-\u9fff々]+)\(([ぁ-ゖァ-ヶー]+)\)|(.)", text):
            kanji, ruby, other = match.groups()
            parts.append((kanji, katakana(ruby)) if kanji else (other, katakana(other)))
        sentences.append(parts)
    return sentences


def main() -> None:
    folder, rohan, output = map(Path, sys.argv[1:4])
    dictionary = read_dictionary(folder)
    sentences = read_rohan(rohan)
    pairs = sorted({key[:2] for key in dictionary} | {p for s in sentences for p in s if HAN.match(p[0])})
    print("words", len(dictionary), "pairs", len(pairs))
    with Pool() as pool:
        probs: Pairs | None = None
        for step in range(3):
            paths = align_parallel(pool, pairs, probs)
            probs = estimate(pairs, paths)
        paths = align_parallel(pool, pairs, probs)
    aligned = {pair: path for pair, path in zip(pairs, paths) if path}
    print("aligned", len(aligned))
    output.mkdir(parents=True, exist_ok=True)
    with open(output / "aligned.pkl", "wb") as file:
        pickle.dump({"dictionary": dictionary, "aligned": aligned, "sentences": sentences, "probs": probs}, file)


if __name__ == "__main__":
    main()
