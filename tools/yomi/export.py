"""学習したモデルを int8 に丸め、間違える単語だけの例外辞書を付けて、ブラウザ用の1ファイルにする。

    python export.py <学習結果のフォルダ> <出力ファイル>

中身は gzip。展開すると [ヘッダーの長さ (uint32)] [ヘッダー (JSON)] [int8 の重み] の順に並ぶ。
"""

import gzip
import json
import pickle
import sys
from collections import Counter, defaultdict
from pathlib import Path

import jax
import jax.numpy as jnp
import numpy as np

from prepare import HAN, KANA_ONLY
from samples import AFTER_FORM, RIGHT_PADDING, symbol
from train import scores

EXCEPTION_COUNT = 3  # 文章にこの回数以上出てきた単語だけ、間違いを例外辞書で直す
WEIGHTS = ["embedding", "conv1", "conv2", "conv3", "project", "reading"]


def quantize(value: np.ndarray, axis: int) -> tuple[np.ndarray, np.ndarray]:
    """axis の並びごとに倍率を1つ持たせて int8 に丸める。"""
    scale = np.abs(value).max(axis=1 - axis, keepdims=True) / 127 + 1e-12
    return np.round(value / scale).astype(np.int8), scale


def main() -> None:
    folder, output = Path(sys.argv[1]), Path(sys.argv[2])
    vocabulary, readings, candidates = pickle.loads((folder / "vocabulary.pkl").read_bytes())
    saved = dict(np.load(folder / "model.npz"))
    table = saved.pop("table")
    kana = np.array([bool(KANA_ONLY.match(r)) for r in readings])
    table = np.where((table >= 0) & kana[table], table, -1)  # カナでない読みは候補にしない

    arrays: list[dict] = []
    blob = b""
    rounded: dict[str, np.ndarray] = {}
    for name in WEIGHTS:
        axis = 0 if name in ("embedding", "reading") else 1  # 層の重みは出力ごと、埋め込みは文字・読みごと
        values, scale = quantize(saved[name], axis)
        rounded[name] = values * scale
        arrays.append({"name": name, "shape": values.shape, "axis": axis,
                       "scale": [float(f"{s:.4g}") for s in scale.ravel()]})
        blob += values.tobytes()
    choices = [[int(r) for r in row if r >= 0] for row in table]
    prior = np.concatenate([saved["prior"][i, table[i] >= 0] for i in range(len(table))])
    prior_scale = float(np.abs(prior).max() / 127)
    prior_values = np.round(prior / prior_scale).astype(np.int8)
    blob += prior_values.tobytes()
    rounded_prior = np.zeros_like(saved["prior"])
    at = 0
    for i, c in enumerate(choices):
        rounded_prior[i, table[i] >= 0] = prior_values[at : at + len(c)] * prior_scale
        at += len(c)
    biases = {k: saved[k] for k in ("bias1", "bias2", "bias3")}
    params = jax.tree.map(jnp.asarray, {**biases, **rounded, "prior": rounded_prior})

    # よく使う単語を1つずつ読ませ、間違えたものだけを例外にする
    ids = {s: i for i, s in enumerate(vocabulary)}
    data = pickle.loads((folder / "aligned.pkl").read_bytes())
    counts: Counter = Counter()
    longer: dict[str, set[str]] = defaultdict(set)  # 送りがなの前まで → 単語全体の読み
    for (surface, reading), n in pickle.loads((folder / "corpus.pkl").read_bytes())["counts"].items():
        counts[surface] += n
        for end in range(2, len(surface)):
            if "ぁ" <= surface[end] <= "ゖ":
                longer[surface[:end]].add(reading)
    best: dict[str, tuple[int, str, str]] = {}
    for (surface, reading, pos, form), cost in data["dictionary"].items():
        if "接" in pos.split("-")[0]:
            continue
        cost += 2000 if "固有名詞" in pos else 0
        if counts[surface] >= EXCEPTION_COUNT and (surface not in best or cost < best[surface][0]):
            best[surface] = (cost, reading, form)
    words = sorted(best)
    texts = [w + AFTER_FORM.get(best[w][2], [""])[0] for w in words]
    length = max(map(len, texts)) + RIGHT_PADDING
    inputs = np.zeros((len(texts), length), np.int32)
    for row, text in enumerate(texts):
        inputs[row, : len(text)] = [ids.get(symbol(c), 1) for c in text]
    run = jax.jit(lambda x: scores(params, x, jnp.asarray(table)).argmax(-1))
    picked = np.concatenate([np.asarray(run(inputs[i : i + 4096])) for i in range(0, len(inputs), 4096)])

    exceptions: dict[str, str] = {}
    for row, word in enumerate(words):
        guess = ""
        for column, char in enumerate(word):
            if not HAN.match(char):
                guess += chr(ord(char) + 0x60) if "ぁ" <= char <= "ゖ" else char
            else:
                found = candidates.get(char, [])
                guess += found[picked[row, column]] if found else "?"
        # 「仕上」（シアゲ）は「仕上がり」の頭でもある。読みが食い違う長い単語があれば、そちらを壊すので使わない
        safe = all(reading.startswith(best[word][1]) for reading in longer[word])
        if guess != best[word][1] and safe:
            exceptions[word] = best[word][1]
    print(f"common words {len(words)}, exceptions {len(exceptions)}")

    header = {
        "symbols": vocabulary,
        "readings": readings,
        "choices": choices,
        "arrays": arrays,
        "priorScale": prior_scale,
        "biases": [[float(f"{b:.4g}") for b in saved[k]] for k in ("bias1", "bias2", "bias3")],
        "exceptions": " ".join(f"{w}:{r}" for w, r in sorted(exceptions.items())),
    }
    text = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode()
    packed = gzip.compress(len(text).to_bytes(4, "little") + text + blob, 9, mtime=0)
    output.write_bytes(packed)
    print(f"weights {len(blob)} bytes, file {len(packed)} bytes")


if __name__ == "__main__":
    main()
