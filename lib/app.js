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

  app.event('app_mention', async ({ event, context, client }) => {
    await client.chat.postMessage({
      channel: event.channel,
      // スレッド内でメンションされたら、そのスレッドに返す
      thread_ts: event.thread_ts ?? event.ts,
      text: buildReply(event.text, context.botUserId),
    });
  });

  return { app, receiver };
}
