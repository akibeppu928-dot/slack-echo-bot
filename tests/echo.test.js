import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReply } from '../lib/echo.js';

const BOT = 'U0BOT';

test('Botへのメンションを除いて、同じ文章を返す', () => {
  assert.equal(buildReply('<@U0BOT> こんにちは', BOT), 'こんにちは');
  assert.equal(buildReply('お疲れ様です <@U0BOT>', BOT), 'お疲れ様です');
});

test('改行とほかの人へのメンションは、そのまま残す', () => {
  assert.equal(buildReply('<@U0BOT> 1行目\n2行目 <@U0OTHER>', BOT), '1行目\n2行目 <@U0OTHER>');
});

test('全員への通知はBotから飛ばさない', () => {
  assert.equal(buildReply('<@U0BOT> <!channel> <!here> <!everyone> 集合', BOT), '@channel @here @everyone 集合');
  assert.equal(buildReply('<@U0BOT> <!subteam^S123|@team> 確認', BOT), '@team 確認');
});

test('メンションだけのときは、使い方を返す', () => {
  assert.equal(buildReply('<@U0BOT>', BOT), '文章をつけてメンションしてください。同じ文章を返します。');
});
