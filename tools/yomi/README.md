# 漢字の読みを推定する小さなモデル

絵文字の文字（`確認中`）から英字のファイル名（`kakuninchuu`）を作るための、漢字の読みを推定するモデル。学習から推論まで自作している。推論は `src/utils/yomi.ts` にあり、ライブラリも WASM も使わない。

作った理由、設計、ほかのモデルとの比較は [docs/yomi-2026-12.md](../../docs/yomi-2026-12.md) に書いた。

## 作り直し方

リポジトリの直下で実行する。学習データと中間ファイルは合わせて1GB を超えるので、リポジトリの外に置く。

```bash
python3 -m venv /tmp/yomi/venv
/tmp/yomi/venv/bin/pip install -r tools/yomi/requirements.txt
```

元データを取得する。

```bash
(
cd /tmp/yomi
base=http://sudachi.s3-website-ap-northeast-1.amazonaws.com/sudachidict-raw/20260428
curl -O $base/small_lex.zip -O $base/core_lex.zip
unzip small_lex.zip && unzip core_lex.zip
curl -o rohan.txt https://raw.githubusercontent.com/mmorise/rohan4600/98082649e1e0d36e950fda1dbc862705acdee6f2/Rohan4600_transcript_utf8.txt
curl -L -o wiki.parquet https://huggingface.co/datasets/wikimedia/wikipedia/resolve/b04c8d1ceb2f5cd4588862100d08de323dccfbaa/20231101.ja/train-00014-of-00015.parquet
curl -L -o tatoeba.json https://huggingface.co/datasets/BackpropBuff/Tatoeba.en-ja/resolve/a22721d8be4c95b0255922552858a993cddac218/Tatoeba.en-ja.json
python3 -c 'import json; print("\n".join(sorted({json.loads(l)["output"].strip() for l in open("tatoeba.json")})))' > tatoeba.txt
)
```

単語の分解、文章の解析、学習例の生成、学習、書き出しの順に進める。4コアの CPU で30分ほどかかり、GPU は使わない。

```bash
py=/tmp/yomi/venv/bin/python
$py tools/yomi/prepare.py /tmp/yomi /tmp/yomi/rohan.txt /tmp/yomi/work
$py tools/yomi/corpus.py /tmp/yomi/work /tmp/yomi/tatoeba.txt /tmp/yomi/wiki.parquet
$py tools/yomi/samples.py /tmp/yomi/work 4800000
$py tools/yomi/train.py /tmp/yomi/work 20000
$py tools/yomi/export.py /tmp/yomi/work src/assets/yomi.bin
```

## 成績表

テストの作り方、採用の条件、間違いの集め方は [docs/yomi-evaluation.md](../../docs/yomi-evaluation.md) に書いた。

[eval/result.md](./eval/result.md) に、今のモデルの正解率と、間違えた言葉の一覧がある。モデルが推定した読みと正しい読みを、それぞれ絵文字の名前に変えて比べている。長音のように名前に出ない違いは、間違いに数えない。読みそのものの一致は `src/utils/yomi.test.ts` が `dev.tsv` で確かめる。

`npm test` が毎回採点し直し、成績表と違えば失敗する。CI でも動くので、モデルや読み方のコードを変えて結果が変わると必ず気づける。変わってよいときは、成績表を更新してコミットする。どの言葉が直り、どの言葉が新しく間違いになったかは、PR の差分で分かる。

```bash
npx vitest run src/utils/yomiEvaluation.test.ts -u
```

使っていて変な読みを見つけたら、`eval/reported.tsv` に `神曲<タブ>かみきょく` のように1行足し、上のコマンドで成績表に加える。間違いを集めた一覧なので正解率は低くて当たり前で、どれだけ直せたかを見る。

## ほかのモデルとの比較

`eval/dev.tsv` は設計や設定を決めるときに見る60語、`eval/test.tsv` は学習の前に決めて最後に1度だけ使う240語として用意した。`test.tsv` は結果を見て不具合を直したので、今は初めて見る言葉での実力を測れない。モデルを作り直して実力を測るときは、学習の前に新しい言葉の一覧を用意する。

```bash
node tools/yomi/compare.mjs src/assets/yomi.bin tools/yomi/eval/test.tsv --errors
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
| [Tatoeba](https://tatoeba.org/) の日本語文 | 話し言葉の頻度と文脈 | 原文は CC BY 2.0 FR（取得先のデータセットの表示は MIT） |
| [日本語版 Wikipedia](https://huggingface.co/datasets/wikimedia/wikipedia) 2023年11月1日版の一部 | 頻度と文脈 | CC BY-SA 3.0 と GFDL |
| [ROHAN4600](https://github.com/mmorise/rohan4600) | ルビ付きの文 | CC0 |

文章の読みは、形態素解析器 [Sudachi](https://github.com/WorksApplications/sudachi.rs)（Apache-2.0）で付けた。文章そのものは `yomi.bin` に入れていない。

`src/assets/yomi.bin` には SudachiDict から作ったものが含まれるので、公開するときは [public/yomi-license.txt](../../public/yomi-license.txt) も一緒に置く。
