export const EMPTY_REPLY = '文章をつけてメンションしてください。同じ文章を返します。';

/** メンションされた本文から、返信する文章を作る。 */
export function buildReply(text, botUserId) {
  const reply = text
    .replace(new RegExp(`<@${botUserId}(\\|[^>]*)?>`, 'g'), '')
    // Botの発言で全員やグループに通知が飛ばないようにする
    .replace(/<!(channel|here|everyone)(\|[^>]*)?>/g, '@$1')
    .replace(/<!subteam\^[^|>]+(?:\|@?([^>]*))?>/g, (_, name) => `@${name || 'group'}`)
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return reply || EMPTY_REPLY;
}
