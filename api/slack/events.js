import { createHandler } from '@vercel/slack-bolt';
import { createBot } from '../../lib/app.js';

let handler;

export async function POST(request) {
  if (!handler) {
    const { app, receiver } = createBot();
    handler = createHandler(app, receiver);
  }
  return handler(request);
}
