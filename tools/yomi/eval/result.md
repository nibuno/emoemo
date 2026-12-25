# 読みモデルの成績表

`npm test` が作るファイル。手で編集しない。見方と更新のしかたは [README.md](../README.md#成績表) を参照。

| 言葉の一覧 | 正解 | 正解率 |
| --- | --- | --- |
| 調整用（dev.tsv） | 59 / 60 | 98.3% |
| テスト用（test.tsv） | 231 / 240 | 96.3% |
| 見つけた間違い（reported.tsv） | 0 / 4 | 0.0% |

## 間違えた言葉

| 言葉の一覧 | 言葉 | 正しい名前 | モデルの名前 |
| --- | --- | --- | --- |
| 調整用 | 祝 | iwai | shuku |
| テスト用 | 一期一会 | ichigoichie | ichikiichie |
| テスト用 | 明日 | ashita | asu |
| テスト用 | 昼飯 | hirumeshi | chuuhan |
| テスト用 | 朝会 | asakai | choukai |
| テスト用 | 満員御礼 | manninnonrei | manninnorei |
| テスト用 | 神回 | kamikai | shinkai |
| テスト用 | 神対応 | kamitaiou | shintaiou |
| テスト用 | 闇深い | yamifukai | yamibukai |
| テスト用 | 餃子 | gyouza | gyoza |
| 見つけた間違い | 神曲 | kamikyoku | shinkyoku |
| 見つけた間違い | 胸熱 | muneatsu | kyounetsu |
| 見つけた間違い | 鬼早い | onihayai | onibayai |
| 見つけた間違い | 飯テロ | meshitero | iitero |
