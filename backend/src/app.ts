import { bodyLimit } from 'hono/body-limit';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { OAuth2Client } from 'google-auth-library';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';
import { getAuthSecret, hashPassword, requireAuth, signToken, verifyPassword, type AuthEnv } from './auth.js';
import { pool } from './db.js';
import { approveStatement } from './statement-import.js';
import {
  assertUuid,
  confirmCommitment,
  createAccount,
  createCommitment,
  deleteTransaction,
  markCommitmentUnpaid,
  materializeOccurrences,
  snoozeCommitment,
  DomainError,
  postTransaction,
  reconcileAccount,
  reverseTransaction,
  updateTransaction,
  updateCommitment,
} from './ledger.js';

const googleOAuthClient = new OAuth2Client();

async function readJsonObject<T extends Record<string, unknown> = Record<string, unknown>>(c: Context): Promise<T> {
  let parsed: unknown;
  try {
    parsed = await c.req.json();
  } catch {
    throw new DomainError('invalid_json', 400);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new DomainError('invalid_json', 400);
  }
  return parsed as T;
}

function getClientIp(c: Context): string {
  const forwarded = c.req.header('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return c.req.header('x-real-ip')?.trim() || 'unknown';
}

export function createApp() {
  const app = new Hono<AuthEnv>();
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
  app.use(
    '*',
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : '*',
    })
  );

  const authRateLimitStore = new Map<string, { count: number; resetAt: number }>();
  const checkAuthRateLimit = (key: string, maxRequests: number, windowMs = 15 * 60 * 1000): boolean => {
    const now = Date.now();
    if (authRateLimitStore.size > 2000) {
      for (const [entryKey, entry] of authRateLimitStore.entries()) {
        if (entry.resetAt <= now) authRateLimitStore.delete(entryKey);
      }
    }
    const existing = authRateLimitStore.get(key);
    if (!existing || existing.resetAt <= now) {
      authRateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (existing.count >= maxRequests) {
      return false;
    }
    existing.count += 1;
    return true;
  };

  app.onError((err, c) => {
    if (err instanceof DomainError) {
      return c.json({ error: err.code }, err.status as 400 | 401 | 404 | 409 | 429);
    }
    console.error('Unhandled API error:', err instanceof Error ? err.message : err);
    return c.json({ error: 'internal_error' }, 500);
  });

  app.get('/health', async (c) => {
    await pool.query('select 1');
    return c.json({ ok: true, database: 'neon-postgres' });
  });

  // --- Auth ---
  const authBodyLimit = bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => c.json({ error: 'payload_too_large' }, 413),
  });

  app.post('/auth/register', authBodyLimit, async (c) => {
    const ip = getClientIp(c);
    if (!checkAuthRateLimit(`register:ip:${ip}`, 20)) {
      return c.json({ error: 'rate_limit_exceeded' }, 429);
    }
    const body = await readJsonObject<{ email?: unknown; displayName?: unknown; password?: unknown }>(c);
    const email = (typeof body.email === 'string' ? body.email : '').trim().toLowerCase();
    const displayName = (typeof body.displayName === 'string' ? body.displayName : '').trim();
    const password = typeof body.password === 'string' ? body.password : '';
    if (email && !checkAuthRateLimit(`register:email:${email}`, 10)) {
      return c.json({ error: 'rate_limit_exceeded' }, 429);
    }
    if (!email.includes('@') || email.length > 254 || displayName.length < 1 || displayName.length > 80 || password.length < 8 || password.length > 128) {
      return c.json({ error: 'invalid_registration_input' }, 400);
    }
    const existing = await pool.query('select 1 from public.app_users where email = $1', [email]);
    if (existing.rowCount) {
      return c.json({ error: 'email_already_registered' }, 409);
    }
    const passwordHash = await hashPassword(password);
    try {
      const res = await pool.query<{ id: string; email: string; display_name: string; session_version: number }>(
        `insert into public.app_users(email, display_name, password_hash) values ($1, $2, $3)
         returning id, email, display_name, session_version`,
        [email, displayName, passwordHash]
      );
      const user = res.rows[0];
      return c.json({ token: signToken(user.id, undefined, user.session_version), user: { id: user.id, email: user.email, displayName: user.display_name } }, 201);
    } catch (err) {
      if ((err as { code?: string })?.code === '23505') {
        return c.json({ error: 'email_already_registered' }, 409);
      }
      throw err;
    }
  });

  app.post('/auth/login', authBodyLimit, async (c) => {
    const ip = getClientIp(c);
    if (!checkAuthRateLimit(`login:ip:${ip}`, 30)) {
      return c.json({ error: 'rate_limit_exceeded' }, 429);
    }
    const body = await readJsonObject<{ email?: unknown; password?: unknown }>(c);
    const email = (typeof body.email === 'string' ? body.email : '').trim().toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (email && !checkAuthRateLimit(`login:email:${email}`, 15)) {
      return c.json({ error: 'rate_limit_exceeded' }, 429);
    }
    if (!email || !password || password.length > 128) {
      return c.json({ error: 'invalid_credentials' }, 401);
    }
    const res = await pool.query<{ id: string; email: string; display_name: string; password_hash: string | null; session_version: number }>(
      `select id, email, display_name, password_hash, session_version from public.app_users where email = $1`,
      [email]
    );
    if (!res.rowCount) return c.json({ error: 'invalid_credentials' }, 401);
    const user = res.rows[0];
    if (!user.password_hash) return c.json({ error: 'invalid_credentials' }, 401);
    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) return c.json({ error: 'invalid_credentials' }, 401);
    return c.json({ token: signToken(user.id, undefined, user.session_version), user: { id: user.id, email: user.email, displayName: user.display_name } });
  });

  app.post('/auth/google', authBodyLimit, async (c) => {
    const ip = getClientIp(c);
    if (!checkAuthRateLimit(`google:ip:${ip}`, 30)) {
      return c.json({ error: 'rate_limit_exceeded' }, 429);
    }
    const body = await readJsonObject<{ idToken?: unknown }>(c);
    const clientIds = (process.env.GOOGLE_CLIENT_IDS || '').split(',').map((v) => v.trim()).filter(Boolean);
    if (!clientIds.length) return c.json({ error: 'google_sign_in_not_configured' }, 503);
    if (typeof body.idToken !== 'string' || !body.idToken || body.idToken.length > 12_000) return c.json({ error: 'invalid_google_token' }, 400);
    let ticket;
    try {
      ticket = await googleOAuthClient.verifyIdToken({ idToken: body.idToken, audience: clientIds });
    } catch {
      return c.json({ error: 'invalid_google_token' }, 401);
    }
    const claims = ticket.getPayload();
    if (!claims?.sub || !claims.email || claims.email_verified !== true) return c.json({ error: 'unverified_google_identity' }, 401);
    if (!checkAuthRateLimit(`google:email:${claims.email.toLowerCase()}`, 15)) {
      return c.json({ error: 'rate_limit_exceeded' }, 429);
    }
    const client = await pool.connect();
    try {
      await client.query('begin');
      const identity = await client.query<{ id: string; email: string; display_name: string; session_version: number }>(
        `select u.id, u.email, u.display_name, u.session_version from public.auth_identities i join public.app_users u on u.id = i.user_id
         where i.provider = 'google' and i.provider_subject = $1 for update of u`, [claims.sub]
      );
      let user = identity.rows[0];
      if (!user) {
        const existingEmail = await client.query('select 1 from public.app_users where email = $1', [claims.email.toLowerCase()]);
        if (existingEmail.rowCount) {
          await client.query('rollback');
          return c.json({ error: 'account_link_required' }, 409);
        }
        const displayName = (claims.name || claims.given_name || claims.email.split('@')[0]).trim().slice(0, 80) || 'Cashflow member';
        const inserted = await client.query<{ id: string; email: string; display_name: string; session_version: number }>(
          `insert into public.app_users(email, display_name, password_hash) values ($1, $2, null) returning id, email, display_name, session_version`,
          [claims.email.toLowerCase(), displayName]
        );
        user = inserted.rows[0];
        await client.query(`insert into public.auth_identities(provider, provider_subject, user_id) values ('google', $1, $2)`, [claims.sub, user.id]);
      }
      await client.query('commit');
      return c.json({ token: signToken(user.id, undefined, user.session_version), user: { id: user.id, email: user.email, displayName: user.display_name } });
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  });

  app.post('/auth/recovery/request', bodyLimit({ maxSize: 4 * 1024 }), async (c) => {
    const body = await readJsonObject<{ email?: unknown }>(c);
    const email = String(typeof body.email === 'string' ? body.email : '').trim().toLowerCase();
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error: 'invalid_email' }, 400);
    const smtpHost = process.env.SMTP_HOST;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    const from = process.env.MAIL_FROM;
    const appUrl = process.env.APP_PUBLIC_URL;
    if (!smtpHost || !smtpUser || !smtpPass || !from || !appUrl) return c.json({ error: 'recovery_not_configured' }, 503);
    const addressHash = crypto.createHmac('sha256', getAuthSecret()).update(email).digest();
    const rate = await pool.query(`insert into public.password_recovery_limits(address_hash) values ($1)
      on conflict (address_hash) do update set
        request_count = case when password_recovery_limits.window_started_at < now() - interval '1 hour' then 1 else password_recovery_limits.request_count + 1 end,
        window_started_at = case when password_recovery_limits.window_started_at < now() - interval '1 hour' then now() else password_recovery_limits.window_started_at end,
        last_requested_at = now()
      where password_recovery_limits.window_started_at < now() - interval '1 hour'
         or (password_recovery_limits.request_count < 3 and password_recovery_limits.last_requested_at < now() - interval '60 seconds')
      returning address_hash`, [addressHash]);
    if (!rate.rowCount) return c.json({ accepted: true, message: 'If a password account exists for that address, recovery instructions have been sent.' }, 202);
    const user = await pool.query<{ id: string }>('select id from public.app_users where email = $1 and password_hash is not null', [email]);
    if (user.rowCount) {
      const raw = crypto.randomBytes(32).toString('base64url');
      const digest = crypto.createHash('sha256').update(raw).digest();
      const expires = new Date(Date.now() + 30 * 60 * 1000);
      await pool.query('delete from public.password_recovery_tokens where user_id = $1', [user.rows[0].id]);
      await pool.query('insert into public.password_recovery_tokens(token_hash, user_id, expires_at) values ($1, $2, $3)', [digest, user.rows[0].id, expires]);
      const transporter = nodemailer.createTransport({ host: smtpHost, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true', auth: { user: smtpUser, pass: smtpPass } });
      const link = `${appUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(raw)}`;
      try {
        await transporter.sendMail({ from, to: email, subject: 'Reset your Cashflow password', text: `Use this link within 30 minutes to reset your Cashflow password:\n\n${link}\n\nIf you did not request this, you can ignore this email.` });
      } catch (error) {
        await pool.query('delete from public.password_recovery_tokens where token_hash = $1', [digest]);
        throw error;
      }
    }
    return c.json({ accepted: true, message: 'If a password account exists for that address, recovery instructions have been sent.' }, 202);
  });

  app.post('/auth/recovery/complete', authBodyLimit, async (c) => {
    const ip = getClientIp(c);
    if (!checkAuthRateLimit(`recovery_complete:ip:${ip}`, 15)) {
      return c.json({ error: 'rate_limit_exceeded' }, 429);
    }
    const body = await readJsonObject<{ token?: unknown; password?: unknown }>(c);
    if (typeof body.token !== 'string' || !body.token || body.token.length > 128 || typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
      return c.json({ error: 'invalid_recovery_input' }, 400);
    }
    const digest = crypto.createHash('sha256').update(body.token).digest();
    const passwordHash = await hashPassword(body.password);
    const client = await pool.connect();
    try {
      await client.query('begin');
      const row = await client.query<{ user_id: string }>(`select user_id from public.password_recovery_tokens where token_hash = $1 and used_at is null and expires_at > now() for update`, [digest]);
      if (!row.rowCount) {
        await client.query('rollback');
        return c.json({ error: 'recovery_link_invalid_or_expired' }, 400);
      }
      await client.query('update public.app_users set password_hash = $1, session_version = session_version + 1 where id = $2', [passwordHash, row.rows[0].user_id]);
      await client.query('delete from public.password_recovery_tokens where user_id = $1', [row.rows[0].user_id]);
      await client.query('commit');
      return c.json({ changed: true });
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  });

  // --- Authenticated Routes ---
  app.use('/api/*', requireAuth);

  app.get('/api/me', async (c) => {
    const userId = c.get('userId');
    const res = await pool.query<{ id: string; email: string; display_name: string }>(
      `select id, email, display_name from public.app_users where id = $1`,
      [userId]
    );
    if (!res.rowCount) return c.json({ error: 'user_not_found' }, 404);
    const u = res.rows[0];
    return c.json({ id: u.id, email: u.email, displayName: u.display_name });
  });

  app.delete('/api/account', bodyLimit({ maxSize: 4 * 1024 }), async (c) => {
    const userId = c.get('userId');
    let reason = '';
    let details: string | null = null;
    try {
      const body = await c.req.json<{ reason?: string; details?: string }>();
      reason = String(body.reason || '').trim().slice(0, 120);
      const rawDetails = String(body.details || '').trim().slice(0, 500);
      details = rawDetails || null;
    } catch {
      // Allow empty DELETE body for backwards compatibility.
    }

    const client = await pool.connect();
    try {
      await client.query('begin');
      if (reason) {
        await client.query(
          `insert into public.account_deletion_feedback(reason, details) values ($1, $2)`,
          [reason, details]
        );
      }
      await client.query(`delete from public.app_users where id = $1`, [userId]);
      await client.query('commit');
      return c.json({ deleted: true });
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  });

  app.get('/api/summary', async (c) => {
    const userId = c.get('userId');
    await materializeOccurrences(userId);
    const [accountsRes, commitmentsRes, txRes] = await Promise.all([
      pool.query(
        `select b.id, b.name, b.kind, b.balance_pesewas::bigint as balance_pesewas, b.access_note, b.created_at,
                a.opening_date::text as "openingDate"
         from public.account_balances b join public.accounts a on a.id = b.id and a.user_id = b.user_id
         where b.user_id = $1 and b.archived_at is null order by b.created_at asc`,
        [userId]
      ),
      pool.query(
        `select id, kind, title, counterparty, amount_pesewas::bigint as amount_pesewas, interest_pesewas::bigint as interest_pesewas,
                interest_mode as "interestMode", due_date::text as "dueDate", recurrence, debt_direction as "debtDirection", term_months as "termMonths", default_account_id as "defaultAccountId",
                snoozed_until::text as "snoozedUntil", status
         from public.commitments where user_id = $1 and status = 'pending' order by due_date asc`,
        [userId]
      ),
      pool.query(
        `select t.id, t.kind, t.amount_pesewas::bigint as amount_pesewas, t.financial_date, t.category, t.note, t.source, t.created_at,
                exists(select 1 from public.ledger_transactions r where r.reversal_of = t.id and r.user_id = t.user_id) as reversed,
                coalesce(json_agg(json_build_object('accountId', e.account_id, 'accountName', a.name, 'signedPesewas', e.signed_pesewas))
                  filter (where e.id is not null), '[]') as effects
         from public.ledger_transactions t
         left join public.account_effects e on e.transaction_id = t.id and e.user_id = t.user_id
         left join public.accounts a on a.id = e.account_id and a.user_id = e.user_id
         where t.user_id = $1
         group by t.id
         order by t.financial_date desc, t.created_at desc
         limit 10`,
        [userId]
      ),
    ]);

    const accounts = accountsRes.rows.map((r) => ({ ...r, balancePesewas: Number(r.balance_pesewas) }));
    const confirmedPesewas = accounts.reduce((acc, a) => acc + a.balancePesewas, 0);
    const commitments = commitmentsRes.rows.map((r) => ({
      ...r,
      amountPesewas: Number(r.amount_pesewas),
      interestPesewas: Number(r.interest_pesewas),
    }));
    const currentMonthYm = new Date().toISOString().slice(0, 7);
    const reservedPesewas = commitments
      .filter(
        (item) =>
          (item.kind === 'bill' || item.kind === 'subscription' || (item.kind === 'debt' && item.debtDirection === 'i_owe')) &&
          ((item.kind === 'debt' && item.recurrence === 'flexible') || (item.dueDate || '').slice(0, 7) <= currentMonthYm)
      )
      .reduce((acc, item) => acc + item.amountPesewas + (item.kind === 'debt' ? item.interestPesewas : 0), 0);
    const availablePesewas = confirmedPesewas - reservedPesewas;

    return c.json({
      confirmedPesewas,
      reservedPesewas,
      availablePesewas,
      accounts,
      pendingCommitments: commitments,
      recentTransactions: txRes.rows.map((t) => ({
        id: t.id,
        kind: t.kind,
        amountPesewas: Number(t.amount_pesewas),
        financialDate: t.financial_date,
        category: t.category,
        note: t.note,
        source: t.source,
        reversed: t.reversed,
        effects: t.effects,
      })),
    });
  });

  // --- Accounts ---
  app.get('/api/accounts', async (c) => {
    const userId = c.get('userId');
    const res = await pool.query(
      `select id, name, kind, opening_pesewas::bigint, balance_pesewas::bigint, access_note, archived_at, created_at
       from public.account_balances where user_id = $1 and archived_at is null order by created_at asc`,
      [userId]
    );
    return c.json({
      accounts: res.rows.map((r) => ({
        id: r.id,
        name: r.name,
        kind: r.kind,
        openingPesewas: Number(r.opening_pesewas),
        balancePesewas: Number(r.balance_pesewas),
        accessNote: r.access_note,
        createdAt: r.created_at,
      })),
    });
  });

  app.post('/api/accounts', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await createAccount(userId, body as Parameters<typeof createAccount>[1]);
    return c.json(res, res.replayed ? 200 : 201);
  });

  app.get('/api/accounts/:id', async (c) => {
    const userId = c.get('userId');
    const id = assertUuid(c.req.param('id'), 'accountId');
    const accRes = await pool.query(
      `select id, name, kind, opening_pesewas::bigint, balance_pesewas::bigint, access_note, created_at
       from public.account_balances where id = $1 and user_id = $2 and archived_at is null`,
      [id, userId]
    );
    if (!accRes.rowCount) return c.json({ error: 'account_not_found' }, 404);
    const trailRes = await pool.query(
      `select t.id, t.kind, t.amount_pesewas::bigint, t.financial_date, t.category, t.note, t.source, e.signed_pesewas::bigint
       from public.account_effects e
       join public.ledger_transactions t on t.id = e.transaction_id and t.user_id = e.user_id
       where e.account_id = $1 and e.user_id = $2
       order by t.financial_date desc, t.created_at desc
       limit 50`,
      [id, userId]
    );
    const r = accRes.rows[0];
    return c.json({
      account: {
        id: r.id,
        name: r.name,
        kind: r.kind,
        openingPesewas: Number(r.opening_pesewas),
        balancePesewas: Number(r.balance_pesewas),
        accessNote: r.access_note,
      },
      trail: trailRes.rows.map((t) => ({
        id: t.id,
        kind: t.kind,
        amountPesewas: Number(t.amount_pesewas),
        signedPesewas: Number(t.signed_pesewas),
        financialDate: t.financial_date,
        category: t.category,
        note: t.note,
        source: t.source,
      })),
    });
  });

  app.post('/api/accounts/:id/reconcile', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await reconcileAccount(userId, c.req.param('id'), body as Parameters<typeof reconcileAccount>[2]);
    return c.json(res, res.replayed ? 200 : 201);
  });

  app.post('/api/accounts/:id/archive', async (c) => {
    const userId = c.get('userId');
    const id = assertUuid(c.req.param('id'), 'accountId');
    const res = await pool.query(
      `update public.accounts set archived_at = now() where id = $1 and user_id = $2 and archived_at is null returning id`,
      [id, userId]
    );
    if (!res.rowCount) return c.json({ error: 'account_not_found' }, 404);
    return c.json({ archived: true, id });
  });

  // --- Transactions ---
  app.get('/api/transactions', async (c) => {
    const userId = c.get('userId');
    const kind = c.req.query('kind');
    const offset = Number(c.req.query('offset') || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) throw new DomainError('invalid_offset');
    const res = await pool.query(
      `select t.id, t.kind, t.amount_pesewas::bigint, t.financial_date, t.category, t.note, t.source, t.created_at,
              (select original.kind from public.ledger_transactions original where original.id = t.reversal_of and original.user_id = t.user_id) as "reversedKind",
              (select original.category from public.ledger_transactions original where original.id = t.reversal_of and original.user_id = t.user_id) as "reversedCategory",
              exists(select 1 from public.ledger_transactions r where r.reversal_of = t.id and r.user_id = t.user_id) as reversed,
              coalesce(json_agg(json_build_object('accountId', e.account_id, 'accountName', a.name, 'signedPesewas', e.signed_pesewas))
                filter (where e.id is not null), '[]') as effects
       from public.ledger_transactions t
       left join public.account_effects e on e.transaction_id = t.id and e.user_id = t.user_id
       left join public.accounts a on a.id = e.account_id and a.user_id = e.user_id
       where t.user_id = $1 and ($2::text is null or t.kind = $2)
       group by t.id
       order by t.financial_date desc, t.created_at desc, t.id desc
       limit 101 offset $3`,
      [userId, kind || null, offset]
    );
    return c.json({
      nextOffset: res.rows.length > 100 ? offset + 100 : null,
      transactions: res.rows.slice(0, 100).map((t) => ({
        id: t.id,
        kind: t.kind,
        amountPesewas: Number(t.amount_pesewas),
        financialDate: t.financial_date,
        category: t.category,
        note: t.note,
        source: t.source,
        reversedKind: t.reversedKind,
        reversedCategory: t.reversedCategory,
        reversed: t.reversed,
        effects: t.effects,
      })),
    });
  });

  app.post('/api/transactions', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await postTransaction(userId, body as Parameters<typeof postTransaction>[1]);
    return c.json(res, res.replayed ? 200 : 201);
  });

  app.get('/api/transactions/:id', async (c) => {
    const userId = c.get('userId');
    const id = assertUuid(c.req.param('id'), 'transactionId');
    const res = await pool.query(
      `select t.id, t.kind, t.amount_pesewas::bigint, t.financial_date, t.category, t.note, t.source, t.created_at,
              exists(select 1 from public.ledger_transactions r where r.reversal_of = t.id and r.user_id = t.user_id) as reversed,
              coalesce(json_agg(json_build_object('accountId', e.account_id, 'accountName', a.name, 'signedPesewas', e.signed_pesewas))
                filter (where e.id is not null), '[]') as effects
       from public.ledger_transactions t
       left join public.account_effects e on e.transaction_id = t.id and e.user_id = t.user_id
       left join public.accounts a on a.id = e.account_id and a.user_id = e.user_id
       where t.id = $1 and t.user_id = $2
       group by t.id`,
      [id, userId]
    );
    if (!res.rowCount) return c.json({ error: 'transaction_not_found' }, 404);
    const t = res.rows[0];
    return c.json({
      transaction: {
        id: t.id,
        kind: t.kind,
        amountPesewas: Number(t.amount_pesewas),
        financialDate: t.financial_date,
        category: t.category,
        note: t.note,
        source: t.source,
        reversed: t.reversed,
        effects: t.effects,
      },
    });
  });

  app.patch('/api/transactions/:id', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await updateTransaction(userId, c.req.param('id'), body as Parameters<typeof updateTransaction>[2]);
    return c.json(res);
  });

  app.delete('/api/transactions/:id', async (c) => {
    const userId = c.get('userId');
    const res = await deleteTransaction(userId, c.req.param('id'));
    return c.json(res);
  });

  app.post('/api/transactions/:id/reverse', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await reverseTransaction(userId, c.req.param('id'), body as Parameters<typeof reverseTransaction>[2]);
    return c.json(res, res.replayed ? 200 : 201);
  });

  // --- Commitments ---
  app.get('/api/commitments', async (c) => {
    const userId = c.get('userId');
    await materializeOccurrences(userId);
    const res = await pool.query(
      `select id, kind, title, counterparty, amount_pesewas::bigint, interest_pesewas::bigint, interest_mode as "interestMode",
              due_date::text as "dueDate", recurrence, debt_direction as "debtDirection", term_months as "termMonths", default_account_id as "defaultAccountId",
              snoozed_until::text as "snoozedUntil", status, resolved_transaction_id as "resolvedTransactionId"
       from public.commitments where user_id = $1 order by status asc, due_date asc`,
      [userId]
    );
    return c.json({
      commitments: res.rows.map((r) => ({
        ...r,
        amountPesewas: Number(r.amount_pesewas),
        interestPesewas: Number(r.interest_pesewas),
      })),
    });
  });

  app.post('/api/commitments', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await createCommitment(userId, body as Parameters<typeof createCommitment>[1]);
    return c.json(res, res.replayed ? 200 : 201);
  });

  app.post('/api/commitments/:id/confirm', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await confirmCommitment(userId, c.req.param('id'), body as Parameters<typeof confirmCommitment>[2]);
    return c.json(res, res.replayed ? 200 : 201);
  });

  app.post('/api/commitments/:id/snooze', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject<{ days?: unknown }>(c);
    const days = typeof body.days === 'number' ? body.days : 1;
    const res = await snoozeCommitment(userId, c.req.param('id'), days);
    return c.json(res);
  });

  app.post('/api/commitments/:id/unpaid', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await markCommitmentUnpaid(userId, c.req.param('id'), body as Parameters<typeof markCommitmentUnpaid>[2]);
    return c.json(res, res.replayed ? 200 : 201);
  });

  app.patch('/api/commitments/:id', async (c) => {
    const userId = c.get('userId');
    const body = await readJsonObject(c);
    const res = await updateCommitment(userId, c.req.param('id'), body as Parameters<typeof updateCommitment>[2]);
    return c.json(res);
  });

  app.post('/api/commitments/:id/dismiss', async (c) => {
    const userId = c.get('userId');
    const id = assertUuid(c.req.param('id'), 'commitmentId');
    const res = await pool.query(
      `with target as (select series_id, due_date from public.commitments where id = $1 and user_id = $2 and status = 'pending')
       update public.commitments c set status = 'dismissed', series_stopped = true
       from target where c.user_id = $2 and c.status = 'pending' and
         (c.id = $1 or (target.series_id is not null and c.series_id = target.series_id and c.due_date >= target.due_date)) returning c.id`,
      [id, userId]
    );
    if (!res.rowCount) return c.json({ error: 'commitment_not_found' }, 404);
    return c.json({ dismissed: true, id });
  });

  // --- Categories ---
  app.get('/api/categories', async (c) => {
    const userId = c.get('userId');
    const res = await pool.query<{
      kind: 'expense' | 'income';
      name: string;
      archived: boolean;
      is_default: boolean;
      is_subscription: boolean;
    }>(
      `select kind, name, archived, is_default, is_subscription
       from public.user_categories
       where user_id = $1
       order by sort_order asc, name asc`,
      [userId]
    );
    const expense: { name: string; archived: boolean; isDefault: boolean; isSubscription?: boolean }[] = [];
    const income: { name: string; archived: boolean; isDefault: boolean }[] = [];
    for (const row of res.rows) {
      if (row.kind === 'expense') {
        expense.push({
          name: row.name,
          archived: row.archived,
          isDefault: row.is_default,
          isSubscription: row.is_subscription,
        });
      } else {
        income.push({
          name: row.name,
          archived: row.archived,
          isDefault: row.is_default,
        });
      }
    }
    return c.json({ expense, income });
  });

  app.put('/api/categories/:kind', async (c) => {
    const userId = c.get('userId');
    const kind = c.req.param('kind');
    if (kind !== 'expense' && kind !== 'income') {
      return c.json({ error: 'invalid_category_kind' }, 400);
    }
    const body = await readJsonObject<{ items?: unknown }>(c);
    if (!Array.isArray(body.items) || body.items.length > 200) {
      return c.json({ error: 'invalid_categories_payload' }, 400);
    }

    const seen = new Set<string>();
    const cleaned: { name: string; archived: boolean; isDefault: boolean; isSubscription: boolean; sortOrder: number }[] = [];
    for (let i = 0; i < body.items.length; i += 1) {
      const raw = body.items[i] as Record<string, unknown> | null;
      if (!raw || typeof raw.name !== 'string') continue;
      const name = raw.name.trim().slice(0, 80);
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push({
        name,
        archived: Boolean(raw.archived),
        isDefault: Boolean(raw.isDefault),
        isSubscription: kind === 'expense' ? Boolean(raw.isSubscription) : false,
        sortOrder: cleaned.length,
      });
    }

    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(`delete from public.user_categories where user_id = $1 and kind = $2`, [userId, kind]);
      for (const item of cleaned) {
        await client.query(
          `insert into public.user_categories(user_id, kind, name, archived, is_default, is_subscription, sort_order)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [userId, kind, item.name, item.archived, item.isDefault, item.isSubscription, item.sortOrder]
        );
      }
      await client.query('commit');
    } catch (err) {
      await client.query('rollback').catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    return c.json({
      kind,
      items: cleaned.map(({ name, archived, isDefault, isSubscription }) =>
        kind === 'expense' ? { name, archived, isDefault, isSubscription } : { name, archived, isDefault }
      ),
    });
  });

  // --- Imports ---
  app.post('/api/imports/approve', bodyLimit({
    maxSize: 512_000,
    onError: (c) => c.json({ error: 'statement_too_large' }, 413),
  }), async (c) => {
    const body = await readJsonObject(c);
    return c.json(await approveStatement(c.get('userId'), body));
  });

  app.get('/api/export', async (c) => {
    const userId = c.get('userId');
    const [accounts, transactions, commitments, reconciliations] = await Promise.all([
      pool.query(`select id, name, kind, opening_pesewas::bigint, balance_pesewas::bigint, access_note from public.account_balances where user_id = $1`, [userId]),
      pool.query(`select id, kind, amount_pesewas::bigint, financial_date, category, note, source, created_at from public.ledger_transactions where user_id = $1 order by financial_date desc`, [userId]),
      pool.query(`select id, kind, title, amount_pesewas::bigint, due_date, status from public.commitments where user_id = $1 order by due_date asc`, [userId]),
      pool.query(`select id, account_id, observed_pesewas::bigint, recorded_pesewas::bigint, difference_pesewas::bigint, reason, created_at from public.reconciliations where user_id = $1`, [userId]),
    ]);
    return c.json({
      exportedAt: new Date().toISOString(),
      currency: 'GHS',
      accounts: accounts.rows.map((r) => ({
        ...r,
        opening_pesewas: Number(r.opening_pesewas),
        balance_pesewas: Number(r.balance_pesewas),
      })),
      transactions: transactions.rows.map((r) => ({
        ...r,
        amount_pesewas: Number(r.amount_pesewas),
      })),
      commitments: commitments.rows.map((r) => ({
        ...r,
        amount_pesewas: Number(r.amount_pesewas),
      })),
      reconciliations: reconciliations.rows.map((r) => ({
        ...r,
        observed_pesewas: Number(r.observed_pesewas),
        recorded_pesewas: Number(r.recorded_pesewas),
        difference_pesewas: Number(r.difference_pesewas),
      })),
    });
  });

  return app;
}
