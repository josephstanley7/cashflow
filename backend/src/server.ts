import './env.js';
import { serve } from '@hono/node-server';
import { getAuthSecret } from './auth.js';
import { createApp } from './app.js';

getAuthSecret();

const port = Number(process.env.PORT || 3001);
const app = createApp();

serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (info) => {
  console.log(`Cashflow API listening on http://0.0.0.0:${info.port}`);
});
