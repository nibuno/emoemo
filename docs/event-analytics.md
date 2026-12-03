# emoemo の操作計測

作成ページは `VITE_ANALYTICS_ENDPOINT` の URL に5種類のイベントを送る。空欄なら送信しない。Worker はイベント名を `index1` と `blob1` に書き込み、受信時刻は Analytics Engine が記録する。

| イベント | blob2 | double1 | double2 | double3 | double4 |
| --- | --- | --- | --- | --- | --- |
| page_open | | | | | |
| download_png | 背景 | 文字色番号 | フォント番号 | | |
| download_gif | 背景 | | | コマ数 | 切替間隔（ms） |
| auto_style_used | | 文字色番号 | フォント番号 | | |
| font_changed | | | フォント番号 | | |

空欄の数値は集計から除く。たとえば GIF の `double1` の値は 0 でも、黒を選んだ回数には含めない。色とフォントの番号は [プリセットの定義](../src/constants.ts) の並び順に対応する。

Worker は本文を拒否すると、`blob1` に `invalid_event`、`blob2` に理由を書き込む。`json` は JSON を読み取れなかった場合、`size` は本文が512バイトを超えた場合、`schema` はイベント名・項目・値が仕様に合わない場合を表す。オリジンの検証やレート制限で拒否した通信は数えない。

## Grafana で表示する

1. Cloudflare で Workers Analytics Engine を有効にし、`EVENTS` を `emoemo_events` に結び付けた emoemo-proxy をデプロイする。続いて送信元のアプリを公開する。最初のイベントを受け取るとデータセットが作成される。
2. Cloudflare の API トークンを、対象アカウントに限定して `Account Analytics Read` 権限で発行する。
3. Grafana に Altinity の ClickHouse プラグインをインストールする。データソースの URL は `https://api.cloudflare.com/client/v4/accounts/<account_id>/analytics_engine/sql`。認証設定はオフにし、カスタム HTTP ヘッダー `Authorization` の値に `Bearer <token>` を登録する。トークンは Grafana のサーバー側にだけ設定する。[Cloudflare の接続手順](https://developers.cloudflare.com/analytics/analytics-engine/grafana/)
4. Grafana の **Dashboards → New → Import** で [ダッシュボード JSON](grafana-events.json) を読み込み、手順3のデータソースを選ぶ。初期表示は過去30日間。色とフォントはパネルで日本語名に変換する。

## SQL API で集計する

下記の SQL を1本ずつファイルに保存して実行する。環境変数には対象のアカウント ID と読み取り用トークンを設定する。

```sh
curl --fail-with-body \
  -H "Authorization: Bearer ${CF_ANALYTICS_READ_TOKEN}" \
  --data-binary @query.sql \
  "https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/analytics_engine/sql"
```

各クエリはサンプリングの重みを足して回数を求める。ページ表示あたりの回数は、同じページで複数回操作すると1を超える。送信に失敗した操作は集計から抜ける。ページ表示が0件の期間は比率を表示しない。

### 形式別ダウンロード回数

```sql
SELECT blob1 AS event, SUM(_sample_interval) AS total
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 IN ('download_png', 'download_gif')
GROUP BY blob1
ORDER BY total DESC
```

### ページ表示1回あたりのおまかせ回数

```sql
SELECT SUM(IF(blob1 = 'auto_style_used', _sample_interval, 0))
       / SUM(IF(blob1 = 'page_open', _sample_interval, 0)) AS uses_per_open
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY
HAVING SUM(IF(blob1 = 'page_open', _sample_interval, 0)) > 0
```

### ページ表示1回あたりのダウンロード回数

```sql
SELECT SUM(IF(blob1 IN ('download_png', 'download_gif'), _sample_interval, 0))
       / SUM(IF(blob1 = 'page_open', _sample_interval, 0)) AS downloads_per_open
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY
HAVING SUM(IF(blob1 = 'page_open', _sample_interval, 0)) > 0
```

### PNG の文字色

```sql
SELECT double1 AS color_index, SUM(_sample_interval) AS total
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 = 'download_png'
GROUP BY double1
ORDER BY total DESC
```

### PNG のフォント

```sql
SELECT double2 AS font_index, SUM(_sample_interval) AS total
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 = 'download_png'
GROUP BY double2
ORDER BY total DESC
```

### PNG・GIF の背景

```sql
SELECT blob2 AS background, SUM(_sample_interval) AS total
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 IN ('download_png', 'download_gif')
GROUP BY blob2
ORDER BY total DESC
```

以下の SQL は直近7日を1時間ごとに集計する。データが1件も届かなかった時間帯には行がない。

### 受理した操作イベント数の推移

受理した5種類のイベントを時間ごとに数える。その時間に受理が1件でもあれば、該当しないイベントの件数は0になる。受理がなければ、その時間の行は返らない。Grafana では列名がそのまま各系列の名前になる。

```sql
SELECT intDiv(toUInt32(timestamp), 3600) * 3600 AS t,
       SUM(IF(blob1 = 'page_open', _sample_interval, 0)) AS page_open,
       SUM(IF(blob1 = 'download_png', _sample_interval, 0)) AS download_png,
       SUM(IF(blob1 = 'download_gif', _sample_interval, 0)) AS download_gif,
       SUM(IF(blob1 = 'auto_style_used', _sample_interval, 0)) AS auto_style_used,
       SUM(IF(blob1 = 'font_changed', _sample_interval, 0)) AS font_changed
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '7' DAY
  AND blob1 IN ('page_open', 'download_png', 'download_gif', 'auto_style_used', 'font_changed')
GROUP BY t
ORDER BY t
```

### 理由別の拒否件数の推移

```sql
SELECT intDiv(toUInt32(timestamp), 3600) * 3600 AS t,
       SUM(IF(blob1 = 'invalid_event' AND blob2 = 'json', _sample_interval, 0)) AS json,
       SUM(IF(blob1 = 'invalid_event' AND blob2 = 'size', _sample_interval, 0)) AS size,
       SUM(IF(blob1 = 'invalid_event' AND blob2 = 'schema', _sample_interval, 0)) AS schema
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '7' DAY
GROUP BY t
ORDER BY t
```

データの保持期間は3か月。月ごとの推移を残すときは、期間を暦月にそろえ、月に一度、集計値と対象期間を Issue または docs に記録する。[Analytics Engine の保持期間](https://developers.cloudflare.com/analytics/analytics-engine/limits/)
