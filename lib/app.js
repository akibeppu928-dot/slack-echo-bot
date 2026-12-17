import { App } from '@slack/bolt';
import { VercelReceiver } from '@vercel/slack-bolt';
import { buildReply } from './echo.js';

/** 環境変数のトークンで、Bot本体と受け口を作る。 */
export function createBot(env = process.env, clientOptions = {}) {
  const receiver = new VercelReceiver({ signingSecret: env.SLACK_SIGNING_SECRET });
  const app = new App({
    token: env.SLACK_BOT_TOKEN,
    signingSecret: env.SLACK_SIGNING_SECRET,
    receiver,
    deferInitialization: true,
    clientOptions,
    // 起動のたびにSlackへ問い合わせない(応答を速くする)
    tokenVerificationEnabled: false,
  });

  // 処理済みのイベントID(Slackが再送してきたときに、二重に返信しない)。
  // サーバーレスでは同じインスタンスにしか効かない、できる範囲の対策。
  const seen = new Set();

  app.event('app_mention', async ({ event, body, context, client }) => {
    // 他のBotからのメンションには返さない(Bot同士でやり取りが止まらなくなるのを防ぐ)
    if (event.bot_id) return;
    // Slackの再送(x-slack-retry-num付き)と、処理済みのイベントIDは無視する
    if (context.retryNum > 0) return;
    if (body?.event_id) {
      if (seen.has(body.event_id)) return;
      seen.add(body.event_id);
      if (seen.size > 500) seen.delete(seen.values().next().value);
    }
    await client.chat.postMessage({
      channel: event.channel,
      // スレッド内でメンションされたら、そのスレッドに返す
      thread_ts: event.thread_ts ?? event.ts,
      text: buildReply(event.text, context.botUserId),
    });
  });

  // 返信の失敗(not_in_channel など)の原因を、Vercelのログで追えるようにする
  app.error(async (error) => {
    console.error('[echo-bot] error:', error?.data?.error ?? error?.message ?? error);
  });

  return { app, receiver };
}
