import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { getAuthSecret, signToken } from '../src/auth.js';
import { pool } from '../src/db.js';

const app = createApp();

async function req(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);
  const res = await app.request(path, { ...init, headers });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Backend security & ledger integrity hardening', () => {
  const createdUserIds: string[] = [];

  after(async () => {
    for (const id of createdUserIds) {
      await pool.query('delete from public.app_users where id = $1', [id]);
    }
    await pool.end();
  });

  it('requires a strong CASHFLOW_AUTH_SECRET in production and rejects non-UUID token subjects', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.CASHFLOW_AUTH_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.CASHFLOW_AUTH_SECRET;
      assert.throws(() => getAuthSecret(), /at least 32 characters/);

      process.env.CASHFLOW_AUTH_SECRET = 'too-short-secret';
      assert.throws(() => getAuthSecret(), /at least 32 characters/);

      process.env.CASHFLOW_AUTH_SECRET = 'a'.repeat(32);
      assert.equal(getAuthSecret(), 'a'.repeat(32));
    } finally {
      if (prevEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevEnv;
      if (prevSecret === undefined) delete process.env.CASHFLOW_AUTH_SECRET;
      else process.env.CASHFLOW_AUTH_SECRET = prevSecret;
    }

    const badToken = signToken('not-a-uuid');
    const me = await req('/api/me', {}, badToken);
    assert.equal(me.status, 401);
    assert.equal(me.data.error, 'unauthenticated');
  });

  it('returns 400 invalid_json on malformed JSON or non-object bodies and enforces auth limits', async () => {
    const malformed = await req('/auth/login', { method: 'POST', body: '{bad-json' });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.data.error, 'invalid_json');

    const arrayBody = await req('/auth/register', { method: 'POST', body: '[]' });
    assert.equal(arrayBody.status, 400);
    assert.equal(arrayBody.data.error, 'invalid_json');

    const longPassword = await req('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: `longpw-${crypto.randomUUID()}@example.com`,
        displayName: 'Long PW',
        password: 'x'.repeat(129),
      }),
    });
    assert.equal(longPassword.status, 400);
    assert.equal(longPassword.data.error, 'invalid_registration_input');
  });

  it('enforces ledger validation, transfer update balance checks, system tx immutability, one-time interest reset, and numeric export', async () => {
    const email = `hardening-${crypto.randomUUID()}@example.com`;
    const reg = await req('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, displayName: 'Hardening User', password: 'password123' }),
    });
    assert.equal(reg.status, 201);
    createdUserIds.push(reg.data.user.id);
    const token = reg.data.token as string;

    const acc1 = await req('/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ requestId: crypto.randomUUID(), name: 'MoMo', kind: 'momo', openingPesewas: 50000 }),
    }, token);
    const acc2 = await req('/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ requestId: crypto.randomUUID(), name: 'Cash', kind: 'cash', openingPesewas: 10000 }),
    }, token);
    assert.equal(acc1.status, 201);
    assert.equal(acc2.status, 201);

    // Invalid financialDate, source, category, note
    assert.equal((await req('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        kind: 'expense',
        amountPesewas: 1000,
        accountId: acc1.data.id,
        financialDate: '2026-02-31',
      }),
    }, token)).data.error, 'invalid_financial_date');

    assert.equal((await req('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        kind: 'expense',
        amountPesewas: 1000,
        accountId: acc1.data.id,
        source: 'hacked',
      }),
    }, token)).data.error, 'invalid_source');

    assert.equal((await req('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        kind: 'expense',
        amountPesewas: 1000,
        accountId: acc1.data.id,
        category: 'c'.repeat(81),
      }),
    }, token)).data.error, 'invalid_category');

    assert.equal((await req('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        kind: 'expense',
        amountPesewas: 1000,
        accountId: acc1.data.id,
        note: 'n'.repeat(281),
      }),
    }, token)).data.error, 'invalid_note');

    // Transfer update insufficient_balance check
    const xfer = await req('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        kind: 'transfer',
        amountPesewas: 10000,
        accountId: acc1.data.id,
        destinationId: acc2.data.id,
      }),
    }, token);
    assert.equal(xfer.status, 201);

    const overEdit = await req(`/api/transactions/${xfer.data.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        amountPesewas: 999999,
        accountId: acc1.data.id,
        destinationId: acc2.data.id,
      }),
    }, token);
    assert.equal(overEdit.status, 400);
    assert.equal(overEdit.data.error, 'insufficient_balance');

    // Reconciliation adjustment cannot be deleted
    const rec = await req(`/api/accounts/${acc2.data.id}/reconcile`, {
      method: 'POST',
      body: JSON.stringify({ requestId: crypto.randomUUID(), observedPesewas: 25000, reason: 'Found cash' }),
    }, token);
    assert.equal(rec.status, 201);

    const txs = await req('/api/transactions', {}, token);
    const adjTx = txs.data.transactions.find((t: { kind: string }) => t.kind === 'adjustment');
    assert.ok(adjTx);
    const delAdj = await req(`/api/transactions/${adjTx.id}`, { method: 'DELETE' }, token);
    assert.equal(delAdj.status, 400);
    assert.equal(delAdj.data.error, 'cannot_delete_system_transaction');

    // Commitment validation & one-time interest reset on monthly recurrence
    const badInterest = await req('/api/commitments', {
      method: 'POST',
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        kind: 'debt',
        title: 'Loan',
        amountPesewas: 10000,
        interestPesewas: 500,
        interestMode: 'invalid_mode',
        dueDate: '2026-12-15',
      }),
    }, token);
    assert.equal(badInterest.status, 400);
    assert.equal(badInterest.data.error, 'invalid_interest_mode');

    const debt = await req('/api/commitments', {
      method: 'POST',
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        kind: 'debt',
        title: 'Monthly Loan',
        amountPesewas: 10000,
        interestPesewas: 1500,
        interestMode: 'once',
        dueDate: '2026-12-15',
        recurrence: 'monthly',
      }),
    }, token);
    assert.equal(debt.status, 201);

    const confirmed = await req(`/api/commitments/${debt.data.id}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ requestId: crypto.randomUUID(), accountId: acc1.data.id }),
    }, token);
    assert.equal(confirmed.status, 201);

    // Commitment-sourced transaction cannot be deleted
    const delCommitmentTx = await req(`/api/transactions/${confirmed.data.id}`, { method: 'DELETE' }, token);
    assert.equal(delCommitmentTx.status, 400);
    assert.equal(delCommitmentTx.data.error, 'cannot_delete_system_transaction');

    // Next monthly occurrence has interest reset to 0 and interestMode null
    const commitments = await req('/api/commitments', {}, token);
    const nextDebt = commitments.data.commitments.find((c: { title: string; status: string }) => c.title === 'Monthly Loan' && c.status === 'pending');
    assert.ok(nextDebt);
    assert.equal(nextDebt.interestPesewas, 0);
    assert.equal(nextDebt.interestMode, null);

    // Export coerces bigint *_pesewas fields to numbers
    const exported = await req('/api/export', {}, token);
    assert.equal(exported.status, 200);
    assert.equal(typeof exported.data.accounts[0].opening_pesewas, 'number');
    assert.equal(typeof exported.data.accounts[0].balance_pesewas, 'number');
    assert.equal(typeof exported.data.transactions[0].amount_pesewas, 'number');
    assert.equal(typeof exported.data.commitments[0].amount_pesewas, 'number');
    assert.equal(typeof exported.data.reconciliations[0].observed_pesewas, 'number');
  });
});
