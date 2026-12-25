"""前後の文字を見て、漢字1文字ごとの読みを候補から選ぶ小さなネットワークを学習する。

    python train.py <samples.py の出力があるフォルダ> <ステップ数>

文字の埋め込み → 幅3の畳み込みを3層（前後3文字まで見える）→ 読みの埋め込みとの内積。
"""

import pickle
import sys
import time
from pathlib import Path

import jax
import jax.numpy as jnp
import numpy as np

EMBEDDING = 40
HIDDEN = 128
OUTPUT = 40
BATCH = 512
RATE = 4e-3
Params = dict[str, jax.Array]


def convolve(x: jax.Array, weight: jax.Array, bias: jax.Array) -> jax.Array:
    padded = jnp.pad(x, ((0, 0), (1, 1), (0, 0)))
    return jnp.concatenate([padded[:, :-2], padded[:, 1:-1], padded[:, 2:]], -1) @ weight + bias


def hidden(params: Params, inputs: jax.Array) -> jax.Array:
    x = params["embedding"][inputs]
    x = jax.nn.relu(convolve(x, params["conv1"], params["bias1"]))
    x = x + jax.nn.relu(convolve(x, params["conv2"], params["bias2"]))
    x = x + jax.nn.relu(convolve(x, params["conv3"], params["bias3"]))
    return x @ params["project"]


def choose(params: Params, x: jax.Array, symbols: jax.Array, table: jax.Array) -> jax.Array:
    """候補ごとの点数。table は文字 → 候補の読みの番号（足りない所は -1）。"""
    choices = table[symbols]
    value = jnp.einsum("...d,...kd->...k", x, params["reading"][choices]) + params["prior"][symbols]
    return jnp.where(choices >= 0, value, -1e9)


def scores(params: Params, inputs: jax.Array, table: jax.Array) -> jax.Array:
    return choose(params, hidden(params, inputs), inputs, table)


def initialize(key: jax.Array, symbols: int, readings: int, table: np.ndarray) -> Params:
    keys = jax.random.split(key, 6)
    normal = lambda k, shape, scale: jax.random.normal(k, shape) * scale
    return {
        "embedding": normal(keys[0], (symbols, EMBEDDING), 0.3),
        "conv1": normal(keys[1], (3 * EMBEDDING, HIDDEN), (3 * EMBEDDING) ** -0.5 * 2),
        "conv2": normal(keys[2], (3 * HIDDEN, HIDDEN), (3 * HIDDEN) ** -0.5),
        "conv3": normal(keys[3], (3 * HIDDEN, HIDDEN), (3 * HIDDEN) ** -0.5),
        **{f"bias{i}": jnp.zeros(HIDDEN) for i in (1, 2, 3)},
        "project": normal(keys[4], (HIDDEN, OUTPUT), HIDDEN**-0.5),
        "reading": normal(keys[5], (readings, OUTPUT), 0.3),
        "prior": jnp.zeros(table.shape),
    }


def main() -> None:
    folder, steps = Path(sys.argv[1]), int(sys.argv[2])
    data = np.load(folder / "samples.npz")
    inputs, targets = data["inputs"].astype(np.int32), data["targets"].astype(np.int32)
    vocabulary, readings, candidates = pickle.loads((folder / "vocabulary.pkl").read_bytes())
    order = {r: i for i, r in enumerate(readings)}
    table = np.full((len(vocabulary), max(map(len, candidates.values()))), -1, np.int32)
    for row, char in enumerate(vocabulary):
        for column, reading in enumerate(candidates.get(char, [])):
            table[row, column] = order[reading]

    params = initialize(jax.random.key(0), len(vocabulary), len(readings), table)
    print("parameters", sum(p.size for p in params.values()), flush=True)
    first = jax.tree.map(jnp.zeros_like, params)
    second = jax.tree.map(jnp.zeros_like, params)
    table_j = jnp.asarray(table)

    def loss(params: Params, x: jax.Array, y: jax.Array) -> tuple[jax.Array, jax.Array]:
        # 読みを当てる位置（漢字）だけを取り出して採点する。個数を固定するため、足りない分は重み 0 で埋める
        size = x.shape[0] * 4
        rows, columns = jnp.nonzero(y >= 0, size=size, fill_value=0)
        mask = jnp.arange(size) < (y >= 0).sum()
        answer = jnp.maximum(y[rows, columns], 0)
        value = choose(params, hidden(params, x)[rows, columns], x[rows, columns], table_j)
        picked = jnp.take_along_axis(jax.nn.log_softmax(value), answer[:, None], -1)[:, 0]
        correct = (value.argmax(-1) == answer) & mask
        return -(picked * mask).sum() / mask.sum(), correct.sum() / mask.sum()

    @jax.jit
    def step(params, first, second, x, y, t):
        (value, accuracy), grads = jax.value_and_grad(loss, has_aux=True)(params, x, y)
        rate = RATE * jnp.minimum(1, t / 300) * 0.5 * (1 + jnp.cos(jnp.pi * jnp.minimum(1, t / steps))) + 1e-6
        first = jax.tree.map(lambda m, g: 0.9 * m + 0.1 * g, first, grads)
        second = jax.tree.map(lambda v, g: 0.99 * v + 0.01 * g * g, second, grads)
        params = jax.tree.map(
            lambda p, m, v: p - rate * (m / (1 - 0.9**t)) / (jnp.sqrt(v / (1 - 0.99**t)) + 1e-8), params, first, second
        )
        return params, first, second, value, accuracy

    held = 20000  # 学習に使わない例
    rng = np.random.default_rng(0)
    begin = time.time()
    for t in range(1, steps + 1):
        rows = rng.integers(held, len(inputs), BATCH)
        params, first, second, value, accuracy = step(params, first, second, inputs[rows], targets[rows], t)
        if t % 500 == 0 or t == 50:
            _, valid = loss(params, inputs[:4000], targets[:4000])
            print(t, f"loss {value:.3f} train {accuracy:.4f} held-out {valid:.4f} {time.time() - begin:.0f}s", flush=True)
    np.savez(folder / "model.npz", table=table, **{k: np.asarray(v) for k, v in params.items()})


if __name__ == "__main__":
    main()
