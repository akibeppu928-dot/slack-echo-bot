# Slack オウム返しBot

Botをメンションすると、同じ文章をスレッドに返します(SKILL BOOST 実案件チャレンジ初級 No.04)。

![Slackで動いている画面。@echo-bot にメンションすると、同じ文章が返ってくる](docs/demo.png)

自分用のSlackワークスペースで動かしたときの画面です(2026-12-17撮影)。

## 構成
- Slack Bolt for JavaScript + @vercel/slack-bolt
- Vercel の関数 `api/slack/events.js` で Slack のイベントを受けます

## 権限(最小限)
- `app_mentions:read` — 自分へのメンションだけを読む
- `chat:write` — 返信する

チャンネルの全メッセージを読む権限は付けていません。

## 運用のきまり
- Botは、招待したチャンネルでだけ動きます。招待先は検証用チャンネルに限ります。
- `@channel` などはそのまま返さず、通知が飛ばない文字に置き換えます。

## 環境変数
`SLACK_BOT_TOKEN` と `SLACK_SIGNING_SECRET`。値はVercelに登録し、リポジトリには入れません。

## 設定手順
1. https://api.slack.com/apps で「From a manifest」を選び、`manifest.json` を貼る(自分で作る場合は、URLを公開先に置き換える)
2. ワークスペースにインストールする
3. Bot User OAuth Token と Signing Secret を Vercel に登録して、公開し直す
4. Event Subscriptions で URL が Verified になることを確認する
5. チャンネルに Bot を招待してメンションする

## テスト
`npm test`

GitHub に push するたびに、GitHub Actions(`.github/workflows/test.yml`)が同じテストを自動で実行します。
