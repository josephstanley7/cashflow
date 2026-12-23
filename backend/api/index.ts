import '../src/env.js';
import { getRequestListener } from '@hono/node-server';
import { getAuthSecret } from '../src/auth.js';
import { createApp } from '../src/app.js';

getAuthSecret();
const app = createApp();

export default getRequestListener(app.fetch);
