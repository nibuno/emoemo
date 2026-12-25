"""文章に形態素解析器 Sudachi で読みを付け、短い断片と、単語が出てきた回数を取り出す。

    python corpus.py <prepare.py の出力先> <文章ファイル>...

文章ファイルは1行1文のテキストか、text 列を持つ Parquet。
"""

import pickle
import random
import re
import sys
import unicodedata
from collections import Counter
from multiprocessing import Pool
from pathlib import Path

import pyarrow.parquet as parquet
from sudachipy import Dictionary, SplitMode

from prepare import HAN, KANA_ONLY

MAX_CHARACTERS = 48_000_000  # 1ファイルから使う量
MAX_LENGTH = 14
Word = tuple[str, str]  # (表記, 読み)
# 解析器の答えのうち、話し言葉に合わないものを直す
OVERRIDES = {("私", "ワタクシ"): "ワタシ", ("日本", "ニッポン"): "ニホン"}


def sentences(path: Path) -> list[str]:
    if path.suffix == ".parquet":
        texts, size = [], 0
        for batch in parquet.ParquetFile(path).iter_batches(256, columns=["text"]):
            for text in batch.column(0).to_pylist():
                texts.append(text)
                size += len(text)
            if size > MAX_CHARACTERS:
                break
    else:
        texts = path.read_text(encoding="utf-8").splitlines()
    parts = (s.strip() for text in texts for s in re.split(r"[。！？!?\n]", text))
    return [s for s in parts if 2 <= len(s) <= 120 and HAN.search(s)]


def analyze(job: tuple[list[str], int, int]) -> tuple[Counter, list[list[Word]]]:
    lines, seed, per_sentence = job
    rng = random.Random(seed)
    tokenizer = Dictionary().tokenizer(mode=SplitMode.C)
    counts: Counter = Counter()
    pieces: list[list[Word]] = []
    for line in lines:
        words: list[Word] = []
        starts: list[int] = []
        for index, token in enumerate(tokenizer.tokenize(unicodedata.normalize("NFKC", line))):
            surface, reading = token.surface(), token.reading_form()
            word = (surface, OVERRIDES.get((surface, reading), reading))
            if words and words[-1][0] == "何" and surface in ("も", "を", "が", "か", "は"):
                words[-1] = ("何", "ナニ")
            words.append(word)
            if HAN.search(surface) and KANA_ONLY.match(reading):
                counts[word] += 1
            if token.part_of_speech()[0] not in ("助詞", "助動詞", "接尾辞", "補助記号", "空白"):
                starts.append(index)
        for _ in range(per_sentence if starts else 0):
            start = rng.choice(starts)
            piece = words[start : start + rng.randint(1, 6)]
            while sum(len(s) for s, _ in piece) > MAX_LENGTH:
                piece.pop()
            if any(HAN.search(s) for s, _ in piece):
                pieces.append(piece)
    return counts, pieces


def main() -> None:
    folder = Path(sys.argv[1])
    total: Counter = Counter()
    pieces: list[list[Word]] = []
    with Pool(4) as pool:
        for name in sys.argv[2:]:
            lines = sentences(Path(name))
            # 会話文は少ないので、1文から多めに切り出す
            per_sentence = 1 if name.endswith(".parquet") else 4
            jobs = [(lines[i : i + 5000], i, per_sentence) for i in range(0, len(lines), 5000)]
            before = len(pieces)
            for counts, found in pool.imap(analyze, jobs):
                total.update(counts)
                pieces += found
            print(name, "sentences", len(lines), "pieces", len(pieces) - before, flush=True)
    with open(folder / "corpus.pkl", "wb") as file:
        pickle.dump({"counts": total, "pieces": pieces}, file)
    print("distinct words", len(total), total.most_common(15))


if __name__ == "__main__":
    main()
