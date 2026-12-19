# emoemo の操作計測

作成ページは `VITE_ANALYTICS_ENDPOINT` の URL に7種類のイベントを送る。空欄なら送信しない。Worker はイベント名を `index1` と `blob1` に書き込み、受信時刻は Analytics Engine が記録する。

| イベント | blob2 | double1 | double2 | double3 | double4 |
| --- | --- | --- | --- | --- | --- |
| page_open | | | | | |
| motion_open | | | | | |
| download_motion_gif | 背景 | | | | |
| download_png | 背景 | 文字色番号 | フォント番号 | | |
| download_gif | 背景 | | | コマ数 | 切替間隔（ms） |
| auto_style_used | 動きを適用したときだけ motion | 文字色番号 | フォント番号 | | |
| font_changed | | | フォント番号 | | |
| invalid_event | 拒否の理由 | | | | |
| ai_fallback | ランダム提案に切り替えた理由 | | | | |

`download_motion_gif` の `blob3` には保存時の動きのキーが入る。動きの選び直しやプレビュー再生では保存回数は増えない。

空欄の数値は集計から除く。たとえば GIF の `double1` の値は 0 でも、黒を選んだ回数には含めない。色とフォントの番号は [プリセットの定義](../src/constants.ts) の並び順に対応する。

Worker は `/event` の本文を拒否すると、`blob1` に `invalid_event`、`blob2` に理由を書き込む。`json` は JSON を読み取れなかった場合、`size` は本文が512バイトを超えた場合、`schema` はイベント名・項目・値が仕様に合わない場合を表す。オリジンの検証やレート制限で拒否した通信は数えない。

Worker は `/suggest` でランダムな提案に切り替えるたびに、`ai_fallback` を1件記録する。ブラウザが GPC や Do Not Track に従って `/event` の送信を止めていても集計する。`blob2` に書くのは次の5値のいずれかで、数値列は使わない。

| 理由 | ランダムな提案に切り替える条件 |
| --- | --- |
| `not_object` | AI の回答から JSON オブジェクトを取得できなかった |
| `out_of_range` | 色番号またはフォント番号が、選択肢の範囲内の整数でなかった |
| `invalid_motion` | 動きの指定がないか、対応する8種類に含まれなかった |
| `no_reason` | 提案理由が文字列でなかったか、空欄だった |
| `ai_error` | Workers AI の呼び出しで例外が発生した |

Workers Free の書き込み枠は1日10万データポイントで、ほかのイベントの書き込みもこの枠に含まれる。[Cloudflare の料金表](https://developers.cloudflare.com/analytics/analytics-engine/pricing/)

## 自分の Chrome を訪問数・PV・操作イベントから除外する

普段使う Chrome プロファイルに[このリポジトリの拡張機能](../tools/chrome-web-analytics-opt-out)を読み込むと、訪問数・PV に加え、ページを開く、画像を保存するなどの操作も今後の集計から除外できる。

1. Chrome のアドレスバーに `chrome://extensions/` と入力し、右上の「デベロッパー モード」をオンにする。
2. 「パッケージ化されていない拡張機能を読み込む」で、このリポジトリの `tools/chrome-web-analytics-opt-out` フォルダを選ぶ。旧版を使っている場合は、そのカードの「再読み込み」を押す。一覧で「emoemo 訪問数・PV・操作イベントの除外」がオンになっていることを確認する。使用中は拡張機能のフォルダを同じ場所に置く。
3. [emoemo](https://nibuno.github.io/emoemo/) で開発者ツールの「ネットワーク」を開き、ページを再読み込みする。`beacon.min.js` と `emoemo-proxy.nibuno.workers.dev/event` がともに `ERR_BLOCKED_BY_CLIENT` または `(blocked:client)` になれば除外できている。画像を保存すると、ファイルがダウンロードされ、操作を記録する `/event` も同じ表示になる。
4. 計測に戻すときは、拡張機能一覧でこの拡張機能をオフにし、emoemo を再読み込みする。

ブロックは送信元ホスト `nibuno.github.io` と送信先で判定する。同じホストの別ページが同じ Cloudflare ビーコンを読み込む場合も対象になる。別のプロファイルや端末には個別に設定する。[Cloudflare の収集仕様](https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/)

この Chrome で除外を有効にしても、`ai_fallback` だけは集計される。拡張機能は `auto_style_used` などを送る `/event` を遮断するが、「おまかせ」に必要な `/suggest` は通す。Worker はそのリクエストの処理中にランダムな提案へ切り替えると、`ai_fallback` を直接記録する。

## Grafana で表示する

1. Cloudflare で Workers Analytics Engine を有効にし、`EVENTS` を `emoemo_events` に結び付けた emoemo-proxy をデプロイする。続いて送信元のアプリを公開する。最初のイベントを受け取るとデータセットが作成される。
2. Cloudflare の API トークンを、対象アカウントに限定して `Account Analytics Read` 権限で発行する。
3. Grafana に Altinity の ClickHouse プラグインをインストールする。データソースの URL は `https://api.cloudflare.com/client/v4/accounts/<account_id>/analytics_engine/sql`。認証設定はオフにし、カスタム HTTP ヘッダー `Authorization` の値に `Bearer <token>` を登録する。トークンは Grafana のサーバー側にだけ設定する。[Cloudflare の接続手順](https://developers.cloudflare.com/analytics/analytics-engine/grafana/)
4. Grafana に Infinity プラグインをインストールし、訪問数・PV 用のデータソースを作る。認証方式は **Bearer Token** にして、手順2のトークンを登録する。**Allowed hosts** に `https://api.cloudflare.com` を追加する。[Infinity の GraphQL 設定](https://grafana.com/docs/plugins/yesoreyeram-infinity-datasource/latest/data-formats/graphql/)
5. Grafana の **Dashboards → New → Import** で [ダッシュボード JSON](grafana-events.json) を読み込む。手順3と手順4のデータソースを選び、Cloudflare のアカウント ID を入力する。初期表示は過去30日間。色とフォントはパネルで日本語名に変換する。

### 訪問数・PV のパネル

「訪問数・ページビュー（合計）」と「訪問数・ページビューの日別推移」は、Cloudflare Web Analytics の値を GraphQL API の `rumPageloadEventsAdaptiveGroups` から読む。`sum.visits` を訪問数、`count` をページビューとして表示する。対象はホストが `nibuno.github.io`、パスが `/emoemo/` で始まるページの読み込み。期間はダッシュボードの時間範囲に合わせる。

日別推移の日付は UTC で区切る。過去30日間を選ぶと、最初と最後の日は1日分そろわない。

パネルを作ったら、同じ期間の値を Cloudflare のダッシュボードと照合する。**Web Analytics** で `nibuno.github.io` を開き、期間を合わせて、パスを `/emoemo/` に絞った訪問数とページビューを比べる。Cloudflare 側の時間範囲の指定が Grafana と異なると、日の境界の扱いで少しずれる。

この2枚は Web Analytics のビーコンから集計しており、`page_open` などの操作イベントとは別の値を表示する。[除外用の拡張機能](#自分の-chrome-を訪問数pv操作イベントから除外する)はビーコンの読み込みと `/event` の送信をどちらも止めるので、有効にしたブラウザのアクセスはこの2枚にも操作イベントのパネルにも数えない。除外は有効にした後のアクセスにだけ効く。過去の集計から自分の訪問を取り除くことはできない。

## Grafana で長期推移を見る

emoemo-proxy の Cron が毎日 01:17 UTC に、前日までの訪問数・ページビューと操作イベント数を日別に集計し、D1 の `emoemo-analytics` に保存する。日付は UTC で区切り、時間別の件数は残さない。日次集計のセットアップと復旧は [emoemo-proxy の README](https://github.com/nibuno/emoemo-proxy#readme) を参照。

1. Cloudflare で対象アカウントに限定し、`D1 Read` 権限だけを持つ API トークンを発行する。
2. Grafana で訪問数・PV 用とは別に、D1 用の Infinity データソースを作る。認証方式は **Bearer Token** にして、手順1のトークンを登録する。**Allowed hosts** に `https://api.cloudflare.com` を追加する。
3. **Dashboards → New → Import** で [長期推移の JSON](grafana-long-term.json) を読み込む。D1 用のデータソースを選び、Cloudflare のアカウント ID と `emoemo-analytics` のデータベース ID を入力する。

初期表示は過去1年。Cron の実行後に「最終集計日」が両方とも UTC の前日になっているか確かめる。月別のグラフには、選んだ期間のうち集計済みの日の合計を表示する。空白は0件とは限らない。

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
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 IN ('download_png', 'download_gif', 'download_motion_gif')
GROUP BY blob1
ORDER BY total DESC
```

### ページ表示1回あたりのおまかせ回数

```sql
SELECT SUM(IF(blob1 = 'auto_style_used', _sample_interval, 0))
       / SUM(IF(blob1 = 'page_open', _sample_interval, 0)) AS uses_per_open
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 IN ('page_open', 'auto_style_used')
HAVING SUM(IF(blob1 = 'page_open', _sample_interval, 0)) > 0
```

### ページ表示1回あたりのダウンロード回数

動く文字のGIFは2026年12月7日の計測開始分から含む。

```sql
SELECT SUM(IF(blob1 IN ('download_png', 'download_gif', 'download_motion_gif'), _sample_interval, 0))
       / SUM(IF(blob1 = 'page_open', _sample_interval, 0)) AS downloads_per_open
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 IN ('page_open', 'download_png', 'download_gif', 'download_motion_gif')
HAVING SUM(IF(blob1 = 'page_open', _sample_interval, 0)) > 0
```

### 動く文字の利用回数とGIF保存の内訳

「開いた」は他のモードからの切り替え、「おまかせを適用」は有効な動きを画面に反映した操作、「GIFを保存」はダウンロード開始を数える。開き直しや複数回の保存もそれぞれ1回とする。計測開始前の利用は含まない。

```sql
SELECT SUM(IF(blob1 = 'motion_open', _sample_interval, 0)) AS opened,
       SUM(IF(blob1 = 'auto_style_used' AND blob2 = 'motion', _sample_interval, 0)) AS suggested,
       SUM(IF(blob1 = 'download_motion_gif', _sample_interval, 0)) AS saved
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 IN ('motion_open', 'auto_style_used', 'download_motion_gif')
```

```sql
SELECT SUM(IF(blob3 = 'bounce', _sample_interval, 0)) AS bounce,
       SUM(IF(blob3 = 'shake', _sample_interval, 0)) AS shake,
       SUM(IF(blob3 = 'bow', _sample_interval, 0)) AS bow,
       SUM(IF(blob3 = 'peek', _sample_interval, 0)) AS peek,
       SUM(IF(blob3 = 'impact', _sample_interval, 0)) AS impact,
       SUM(IF(blob3 = 'spin', _sample_interval, 0)) AS spin,
       SUM(IF(blob3 = 'glide', _sample_interval, 0)) AS glide,
       SUM(IF(blob3 = 'sleep', _sample_interval, 0)) AS sleep
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 = 'download_motion_gif'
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
WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 IN ('download_png', 'download_gif', 'download_motion_gif')
GROUP BY blob2
ORDER BY total DESC
```

以下の SQL は直近7日を1時間ごとに集計する。データが1件も届かなかった時間帯には行がない。

### 受理した操作イベント数の推移

受理した7種類のイベントを時間ごとに数える。その時間に受理が1件でもあれば、該当しないイベントの件数は0になる。受理がなければ、その時間の行は返らない。Grafana では列名がそのまま各系列の名前になる。

```sql
SELECT intDiv(toUInt32(timestamp), 3600) * 3600 AS t,
       SUM(IF(blob1 = 'page_open', _sample_interval, 0)) AS page_open,
       SUM(IF(blob1 = 'motion_open', _sample_interval, 0)) AS motion_open,
       SUM(IF(blob1 = 'download_png', _sample_interval, 0)) AS download_png,
       SUM(IF(blob1 = 'download_gif', _sample_interval, 0)) AS download_gif,
       SUM(IF(blob1 = 'download_motion_gif', _sample_interval, 0)) AS download_motion_gif,
       SUM(IF(blob1 = 'auto_style_used', _sample_interval, 0)) AS auto_style_used,
       SUM(IF(blob1 = 'font_changed', _sample_interval, 0)) AS font_changed
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '7' DAY
  AND blob1 IN ('page_open', 'motion_open', 'download_png', 'download_gif', 'download_motion_gif', 'auto_style_used', 'font_changed')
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
  AND blob1 IN ('page_open', 'motion_open', 'download_png', 'download_gif', 'download_motion_gif', 'auto_style_used', 'font_changed', 'invalid_event')
GROUP BY t
ORDER BY t
```

### おまかせがランダムな提案に切り替わった件数

その時間に発生した切り替えを理由別に数える。切り替えが1件もなかった時間帯には行がない。

```sql
SELECT intDiv(toUInt32(timestamp), 3600) * 3600 AS t,
       SUM(IF(blob2 = 'not_object', _sample_interval, 0)) AS not_object,
       SUM(IF(blob2 = 'out_of_range', _sample_interval, 0)) AS out_of_range,
       SUM(IF(blob2 = 'no_reason', _sample_interval, 0)) AS no_reason,
       SUM(IF(blob2 = 'ai_error', _sample_interval, 0)) AS ai_error
FROM emoemo_events
WHERE timestamp > NOW() - INTERVAL '7' DAY AND blob1 = 'ai_fallback'
GROUP BY t
ORDER BY t
```

[Analytics Engine の保持期間](https://developers.cloudflare.com/analytics/analytics-engine/limits/)は3か月。日別の件数は emoemo-proxy が D1 に自動で保存する。

## イベントを増やすときに直す場所

ブラウザから送るイベントでは次の7項目を確認する。Worker 内で発生するイベントでは3〜7を確認し、3では発生箇所から書き込む。**ポリシーを後回しにしない。** 送っているのに書いていない状態を作らないため、コードと同じ PR で直す。

| # | 場所 | 何を直すか |
|---|---|---|
| 1 | `src/types/analytics.ts` | `AnalyticsEventParams` にイベント名と値の型を足す |
| 2 | 呼び出し側（`src/App.tsx` など） | `trackEvent` を呼ぶ |
| 3 | `nibuno/emoemo-proxy` の `src/index.ts` | `eventDataPoint` の `switch` に `case` を足す。値があれば blob・double の空き枠に割り当てる |
| 4 | この文書の冒頭の表と該当する SQL | 枠の割り当てと集計クエリ |
| 5 | `docs/grafana-events.json` と `docs/grafana-long-term.json` | パネルのクエリ。**`SELECT` の列と `WHERE` の両方** |
| 6 | `privacy.html` | **送られる情報**。計測の内容を列挙しているので、増えたぶんを書く |
| 7 | `nibuno/emoemo-proxy` の `src/rollup.ts` と `migrations` | 日次集計で保存するのは `blob1`〜`blob3` と `double1`〜`double4` だけ。`blob4` 以降や `double5` 以降を使うときは、集計処理を直し、D1 に列を足す |

### 忘れたときに何が起きるか

| 忘れた場所 | 起きること | 気づけるか |
|---|---|---|
| 3（Worker） | Worker が本文を拒否する | **気づける。** `invalid_event` の `schema` が立つ |
| 1・2（送信側） | そのイベントが送られない | **気づけない** |
| 5（パネル） | グラフに現れない | **気づけない。** ほかの系列は正常に見える |
| 6（ポリシー） | 書いていない送信が走る | **気づけない** |
| 7（日次集計） | 新しい枠の値が D1 に残らない | **気づけない。** 件数は集計される |

**検知できるのは3だけ。** ほかは仕組みがないので、この表を手で確かめる。グラフが動いていることは、全イベントが届いていることを意味しない。

### 枠の割り当てを動かさない

blob と double は位置で意味が決まる。**既存の列の意味を変えると、過去のデータが読めなくなる。** 新しい値は空き枠に足す。

`blob2` には、ダウンロード時の背景、`invalid_event` の拒否理由、`ai_fallback` の切り替え理由が入る。集計するときは `blob1` で対象のイベントを絞る。
