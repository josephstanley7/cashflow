import crypto from 'node:crypto';
import { promisify } from 'node:util';
import type { Context, Next } from 'hono';

const scrypt = promisify(crypto.scrypt);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getAuthSecret(): string {
  const secret = process.env.CASHFLOW_AUTH_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret.length < 32) {
      throw new Error('CASHFLOW_AUTH_SECRET must be at least 32 characters in production');
    }
    return secret;
  }
  if (secret && secret.length > 0) {
    return secret;
  }
  return crypto.createHash('sha256').update(process.env.DATABASE_URL || 'cashflow-dev-secret').digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hex] = stored.split(':');
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, 'hex');
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function signToken(userId: string, ttlSeconds = 60 * 60 * 24 * 30, sessionVersion = 0): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + ttlSeconds, ver: sessionVersion })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyToken(token: string): { userId: string; sessionVersion: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getAuthSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: string; exp?: number; ver?: number };
    const version = parsed.ver ?? 0;
    if (!parsed.sub || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000) || !Number.isInteger(version)) return null;
    return { userId: parsed.sub, sessionVersion: version };
  } catch {
    return null;
  }
}

export type AuthEnv = {
  Variables: {
    userId: string;
  };
};

export async function requireAuth(c: Context<AuthEnv>, next: Next) {
  const header = c.req.header('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const verified = verifyToken(token);
  if (!verified || !UUID_RE.test(verified.userId)) {
    return c.json({ error: 'unauthenticated' }, 401);
  }
  const { pool } = await import('./db.js');
  const session = await pool.query<{ session_version: number }>(
    'select session_version from public.app_users where id = $1', [verified.userId]
  );
  if (!session.rowCount || session.rows[0].session_version !== verified.sessionVersion) return c.json({ error: 'unauthenticated' }, 401);
  c.set('userId', verified.userId);
  await next();
}
