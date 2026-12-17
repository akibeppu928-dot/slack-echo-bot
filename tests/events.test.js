import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

// テスト専用の架空の値
process.env.SLACK_SIGNING_SECRET = 'test-signing-secret';
process.env.SLACK_BOT_TOKEN = 'xoxb-test';
const { POST } = await import('../api/slack/events.js');

function request(body, secret) {
  const raw = JSON.stringify(body);
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = 'v0=' + createHmac('sha256', secret).update(`v0:${ts}:${raw}`).digest('hex');
  return new Request('http://localhost/api/slack/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-slack-request-timestamp': ts, 'x-slack-signature': sig },
    body: raw,
  });
}

test('SlackのURL確認に、challengeを返す', async () => {
  const res = await POST(request({ type: 'url_verification', challenge: 'abc123' }, 'test-signing-secret'));
  assert.equal(res.status, 200);
  assert.match(await res.text(), /abc123/);
});

test('署名が違うリクエストは断る', async () => {
  const res = await POST(request({ type: 'url_verification', challenge: 'abc123' }, 'wrong-secret'));
  assert.equal(res.status, 401);
});

test('メンションされたら、同じ文章をスレッドに返す', async () => {
  // Slack APIへの通信は、ここで受け取って記録する(外には出さない)
  const { createServer } = await import('node:http');
  const calls = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      calls.push({ path: req.url, body: Object.fromEntries(new URLSearchParams(body)) });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: true, bot_id: 'B1', user_id: 'U0BOT', team_id: 'T1' }));
    });
  });
  await new Promise((r) => server.listen(0, r));
  const { createBot } = await import('../lib/app.js');
  const { createHandler } = await import('@vercel/slack-bolt');
  const { app, receiver } = createBot(process.env, { slackApiUrl: `http://localhost:${server.address().port}/api/` });
  const handler = createHandler(app, receiver);

  const res = await handler(request({
    type: 'event_callback', team_id: 'T1', api_app_id: 'A1', event_id: 'Ev1', event_time: 1,
    event: { type: 'app_mention', user: 'U1', channel: 'C1', ts: '111.222', text: '<@U0BOT> こんにちは' },
  }, 'test-signing-secret'));
  assert.equal(res.status, 200);
  for (let i = 0; i < 50 && !calls.some((c) => c.path.endsWith('chat.postMessage')); i++) {
    await new Promise((r) => setTimeout(r, 20));
  }
  const post = calls.find((c) => c.path.endsWith('chat.postMessage'));
  assert.deepEqual(
    { channel: post.body.channel, thread_ts: post.body.thread_ts, text: post.body.text },
    { channel: 'C1', thread_ts: '111.222', text: 'こんにちは' },
  );
  server.closeAllConnections();
  server.close();
});

// --- ここから追加: bot_id・再送・二重の確認 ---
async function startBot() {
  const { createServer } = await import('node:http');
  const calls = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      calls.push({ path: req.url, body: Object.fromEntries(new URLSearchParams(body)) });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: true, bot_id: 'B1', user_id: 'U0BOT', team_id: 'T1' }));
    });
  });
  await new Promise((r) => server.listen(0, r));
  const { createBot } = await import('../lib/app.js');
  const { createHandler } = await import('@vercel/slack-bolt');
  const { app, receiver } = createBot(process.env, { slackApiUrl: `http://localhost:${server.address().port}/api/` });
  const handler = createHandler(app, receiver);
  const posts = () => calls.filter((c) => c.path.endsWith('chat.postMessage'));
  const stop = () => { server.closeAllConnections(); server.close(); };
  return { handler, posts, stop };
}

function mention(eventId, extra = {}) {
  return {
    type: 'event_callback', team_id: 'T1', api_app_id: 'A1', event_id: eventId, event_time: 1,
    event: { type: 'app_mention', user: 'U1', channel: 'C1', ts: '111.222', text: '<@U0BOT> こんにちは', ...extra },
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('他のBotからのメンションには返信しない', async () => {
  const { handler, posts, stop } = await startBot();
  try {
    const res = await handler(request(mention('Ev10', { bot_id: 'B999' }), 'test-signing-secret'));
    assert.equal(res.status, 200);
    await wait(300);
    assert.equal(posts().length, 0);
  } finally {
    stop();
  }
});

test('同じイベントIDが再送されても、返信は1回だけ', async () => {
  const { handler, posts, stop } = await startBot();
  try {
    await handler(request(mention('Ev20'), 'test-signing-secret'));
    for (let i = 0; i < 50 && posts().length < 1; i++) await wait(20);
    await handler(request(mention('Ev20'), 'test-signing-secret'));
    await wait(300);
    assert.equal(posts().length, 1);
  } finally {
    stop();
  }
});

test('再送ヘッダー(x-slack-retry-num)つきのイベントには返信しない', async () => {
  const { handler, posts, stop } = await startBot();
  try {
    const req = request(mention('Ev30'), 'test-signing-secret');
    const retry = new Request(req.url, {
      method: 'POST',
      headers: { ...Object.fromEntries(req.headers), 'x-slack-retry-num': '1', 'x-slack-retry-reason': 'http_timeout' },
      body: await req.text(),
    });
    const res = await handler(retry);
    assert.equal(res.status, 200);
    await wait(300);
    assert.equal(posts().length, 0);
  } finally {
    stop();
  }
});
