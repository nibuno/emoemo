# 漢字の読みを推定する小さなモデル

絵文字の文字（`確認中`）から英字のファイル名（`kakuninchuu`）を作るための、漢字の読みを推定するモデル。学習から推論まで自作している。推論は `src/utils/yomi.ts` にあり、ライブラリも WASM も使わない。

作った理由、設計、ほかのモデルとの比較は [docs/yomi-2026-12.md](../../docs/yomi-2026-12.md) に書いた。

## 作り直し方

リポジトリの直下で実行する。学習データ（約35MB の zip）と中間ファイルは大きいので、リポジトリの外に置く。

```bash
python3 -m venv /tmp/yomi/venv
/tmp/yomi/venv/bin/pip install -r tools/yomi/requirements.txt
```

元データを取得する。

```bash
cd /tmp/yomi
base=http://sudachi.s3-website-ap-northeast-1.amazonaws.com/sudachidict-raw/20260428
curl -O $base/small_lex.zip -O $base/core_lex.zip
unzip small_lex.zip && unzip core_lex.zip
curl -o rohan.txt https://raw.githubusercontent.com/mmorise/rohan4600/98082649e1e0d36e950fda1dbc862705acdee6f2/Rohan4600_transcript_utf8.txt
```

分解、学習例の生成、学習、書き出しの順に進める。

```bash
py=/tmp/yomi/venv/bin/python
$py tools/yomi/prepare.py /tmp/yomi /tmp/yomi/rohan.txt /tmp/yomi/work
$py tools/yomi/samples.py /tmp/yomi/work 1600000
$py tools/yomi/train.py /tmp/yomi/work @STEPS@
$py tools/yomi/export.py /tmp/yomi/work public/yomi.bin
```

## 採点

`eval/dev.tsv` は設計や設定を決めるときに見る60語、`eval/test.tsv` は学習の前に決めて最後に1度だけ使う240語。

```bash
node tools/yomi/compare.mjs public/yomi.bin tools/yomi/eval/test.tsv --errors
```

既存のモデルと比べるときは、`/tmp/yomi/others` に次を置いて、引数の最後に渡す。

- `npm install --ignore-scripts --legacy-peer-deps chibi-runtime@0.6.0 chibi-runtime-lexibit@0.1.1`
- [simulacra-inc/chibi-yomi](https://huggingface.co/simulacra-inc/chibi-yomi) の `words.tsv` と、`chibi-runtime/chibi-yomi-int4.gguf`（`yomi.gguf` に改名）
- [sizumita/lexibit-yomi](https://huggingface.co/sizumita/lexibit-yomi) の `dictionary.lyx` と、`lexibit-runtime/lexibit-yomi-standard.lbq`（`standard.lbq` に改名）

既存のモデルは採点の比較だけに使い、その出力は学習に使っていない。

## 学習に使ったデータ

| データ | 使い方 | ライセンス |
| --- | --- | --- |
| [SudachiDict](https://github.com/WorksApplications/SudachiDict) 20260428 の small と core | 単語の読みと使われやすさ。例外辞書にもこの読みが入る | Apache-2.0（UniDic と NEologd の一部を含む） |
| [ROHAN4600](https://github.com/mmorise/rohan4600) | ルビ付きの文 | CC0 |

`public/yomi.bin` には SudachiDict から作ったものが含まれるので、公開するときは [public/yomi-license.txt](../../public/yomi-license.txt) も一緒に置く。
