import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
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

describe('Cashflow Neon Ledger API', () => {
  const createdUserIds: string[] = [];

  after(async () => {
    for (const id of createdUserIds) {
      await pool.query('delete from public.app_users where id = $1', [id]);
    }
    await pool.end();
  });

  it('posts only approved statement rows and prevents same-file replays', async () => {
    const register = async () => {
      const user = await req('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email: `statement-${crypto.randomUUID()}@example.com`, displayName: 'Statement test', password: 'test-password-123' }),
      });
      assert.equal(user.status, 201);
      createdUserIds.push(user.data.user.id);
      return user.data.token as string;
    };
    const owner = await register();
    const other = await register();
    const account = await req('/api/accounts', {
      method: 'POST',
      body: JSON.stringify({ requestId: crypto.randomUUID(), name: 'CSV', kind: 'bank', openingPesewas: 1000, openingDate: '2024-01-01' }),
    }, owner);
    assert.equal(account.status, 201);
    const row = { row: 2, title: 'Synthetic expense', financialDate: '2024-01-02', signedPesewas: -125 };
    const approve = (token: string, digest: string, rows: (typeof row)[]) =>
      req('/api/imports/approve', {
        method: 'POST',
        body: JSON.stringify({ accountId: account.data.id, fileDigest: digest.repeat(64), rows }),
      }, token);
    assert.equal((await approve(other, 'a', [row])).status, 404);
    assert.equal((await approve(owner, 'a', [{ ...row, signedPesewas: 0.5 }])).status, 400);
    assert.deepEqual((await approve(owner, 'a', [{ ...row, row: 3, financialDate: '2024-01-01' }])).data.outcomes,
      [{ row: 3, status: 'date_out_of_range' }]);
    assert.equal((await req('/api/summary', {}, owner)).data.confirmedPesewas, 1000);
    const concurrent = await Promise.all([approve(owner, 'a', [row]), approve(owner, 'a', [row])]);
    assert.deepEqual(concurrent.map((result) => result.data.outcomes[0].status).sort(), ['already_imported', 'imported']);
    assert.deepEqual((await approve(owner, 'b', [row])).data.outcomes, [{ row: 2, status: 'possible_duplicate' }]);
    assert.equal((await req('/api/summary', {}, owner)).data.confirmedPesewas, 875);
    assert.equal((await req(`/api/accounts/${account.data.id}/archive`, { method: 'POST' }, owner)).status, 200);
    assert.equal((await approve(owner, 'c', [row])).status, 404);
  });

  it('enforces owner isolation, idempotency, transfers, and commitment confirmation', async () => {
    const emailA = `usera-${Date.now()}@example.com`;
    const emailB = `userb-${Date.now()}@example.com`;

    const regA = await req('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: emailA, displayName: 'Ama', password: 'password123' }),
    });
    assert.equal(regA.status, 201);
    createdUserIds.push(regA.data.user.id);
    const tokenA = regA.data.token as string;

    const regB = await req('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: emailB, displayName: 'Kwame', password: 'password123' }),
    });
    assert.equal(regB.status, 201);
    createdUserIds.push(regB.data.user.id);
    const tokenB = regB.data.token as string;

    // 1. Idempotent account creation
    const accReqId = crypto.randomUUID();
    const acc1 = await req(
      '/api/accounts',
      { method: 'POST', body: JSON.stringify({ requestId: accReqId, name: 'MTN MoMo', kind: 'momo', openingPesewas: 120000 }) },
      tokenA
    );
    assert.equal(acc1.status, 201);
    const acc1Replay = await req(
      '/api/accounts',
      { method: 'POST', body: JSON.stringify({ requestId: accReqId, name: 'MTN MoMo', kind: 'momo', openingPesewas: 120000 }) },
      tokenA
    );
    assert.equal(acc1Replay.status, 200);
    assert.equal(acc1Replay.data.replayed, true);
    assert.equal(acc1Replay.data.id, acc1.data.id);

    const acc2 = await req(
      '/api/accounts',
      { method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID(), name: 'Cash', kind: 'cash', openingPesewas: 35000 }) },
      tokenA
    );
    assert.equal(acc2.status, 201);

    // 2. Owner isolation: User B cannot read User A's account
    const forbiddenRead = await req(`/api/accounts/${acc1.data.id}`, {}, tokenB);
    assert.equal(forbiddenRead.status, 404);

    // 3. Own-account transfer changes two accounts, not total wealth
    const txReqId = crypto.randomUUID();
    const xfer = await req(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          requestId: txReqId,
          kind: 'transfer',
          amountPesewas: 20000,
          accountId: acc1.data.id,
          destinationId: acc2.data.id,
          note: 'MoMo to Cash',
        }),
      },
      tokenA
    );
    assert.equal(xfer.status, 201);

    // 4. Pending bill reserves from available, expected income does not add until confirmed
    const bill = await req(
      '/api/commitments',
      {
        method: 'POST',
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          kind: 'bill',
          title: 'School fees',
          amountPesewas: 65000,
          dueDate: '2026-12-10',
        }),
      },
      tokenA
    );
    assert.equal(bill.status, 201);

    const expIncome = await req(
      '/api/commitments',
      {
        method: 'POST',
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          kind: 'expected_income',
          title: 'Salary',
          amountPesewas: 260000,
          dueDate: '2026-12-30',
        }),
      },
      tokenA
    );
    assert.equal(expIncome.status, 201);

    const summary = await req('/api/summary', {}, tokenA);
    assert.equal(summary.status, 200);
    assert.equal(summary.data.confirmedPesewas, 155000); // 120000 + 35000 unchanged by transfer
    assert.equal(summary.data.reservedPesewas, 65000);
    assert.equal(summary.data.availablePesewas, 90000);

    // 5. Confirm expected income -> now enters confirmed balance
    const confirmInc = await req(
      `/api/commitments/${expIncome.data.id}/confirm`,
      { method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID(), accountId: acc1.data.id }) },
      tokenA
    );
    assert.equal(confirmInc.status, 201);

    const afterSummary = await req('/api/summary', {}, tokenA);
    assert.equal(afterSummary.data.confirmedPesewas, 415000);
    assert.equal(afterSummary.data.availablePesewas, 350000);

    // 6. Transfer exceeding source balance is rejected
    const overXfer = await req(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          kind: 'transfer',
          amountPesewas: 9999999,
          accountId: acc2.data.id,
          destinationId: acc1.data.id,
        }),
      },
      tokenA
    );
    assert.equal(overXfer.status, 400);
    assert.equal(overXfer.data.error, 'insufficient_balance');

    // 7. Edit & delete posted transaction updates balances cleanly
    const exp = await req(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          kind: 'expense',
          amountPesewas: 5000,
          accountId: acc1.data.id,
          category: 'Food',
        }),
      },
      tokenA
    );
    assert.equal(exp.status, 201);

    const edited = await req(
      `/api/transactions/${exp.data.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ requestId: crypto.randomUUID(), amountPesewas: 5000, accountId: acc2.data.id, category: 'Food' }),
      },
      tokenA
    );
    assert.equal(edited.status, 200);

    const del = await req(`/api/transactions/${edited.data.id}`, { method: 'DELETE' }, tokenA);
    assert.equal(del.status, 200);

    const finalSummary = await req('/api/summary', {}, tokenA);
    assert.equal(finalSummary.data.confirmedPesewas, 415000);

    // 8. Monthly subscription: reserves without deducting, supports snooze, unpaid (0 deduction + next month), and paid (deducts + next month)
    const sub = await req(
      '/api/commitments',
      {
        method: 'POST',
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          kind: 'subscription',
          title: 'Netflix',
          amountPesewas: 15000,
          dueDate: '2026-12-20',
          recurrence: 'monthly',
          defaultAccountId: acc1.data.id,
        }),
      },
      tokenA
    );
    assert.equal(sub.status, 201);

    const subSummary = await req('/api/summary', {}, tokenA);
    assert.equal(subSummary.data.confirmedPesewas, 415000);
    assert.equal(subSummary.data.reservedPesewas, 80000); // 65000 bill + 15000 subscription

    const snoozed = await req(
      `/api/commitments/${sub.data.id}/snooze`,
      { method: 'POST', body: JSON.stringify({ days: 2 }) },
      tokenA
    );
    assert.equal(snoozed.status, 200);
    assert.ok(snoozed.data.snoozedUntil);

    const unpaid = await req(
      `/api/commitments/${sub.data.id}/unpaid`,
      { method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID() }) },
      tokenA
    );
    assert.equal(unpaid.status, 201);
    const afterUnpaid = await req('/api/summary', {}, tokenA);
    assert.equal(afterUnpaid.data.confirmedPesewas, 415000); // 0 deducted when unpaid
    const nextPending = afterUnpaid.data.pendingCommitments.find((c: { kind: string; dueDate: string }) => c.kind === 'subscription' && c.dueDate === '2027-01-20');
    assert.ok(nextPending);
    const nextSubId = nextPending.id;
    assert.equal(nextPending.dueDate, '2027-01-20');

    const paid = await req(
      `/api/commitments/${nextSubId}/confirm`,
      { method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID(), accountId: acc1.data.id }) },
      tokenA
    );
    assert.equal(paid.status, 201);

    const afterPaid = await req('/api/summary', {}, tokenA);
    assert.equal(afterPaid.data.confirmedPesewas, 400000); // 415000 - 15000
    const febSub = afterPaid.data.pendingCommitments.find(
      (c: { kind: string; dueDate: string }) => c.kind === 'subscription' && c.dueDate === '2027-02-20'
    );
    assert.ok(febSub);
  });
  it('tracks partial debt payments, reversals and a loan created atomically', async () => {
    const user = await req('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: `planning-${crypto.randomUUID()}@example.com`, displayName: 'Planning test', password: 'test-password-123' }),
    });
    assert.equal(user.status, 201);
    createdUserIds.push(user.data.user.id);
    const token = user.data.token as string;
    const account = await req('/api/accounts', {
      method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID(), name: 'Cash', kind: 'cash', openingPesewas: 100000 }),
    }, token);
    assert.equal(account.status, 201);
    const dueDate = new Date().toISOString().slice(0, 10);
    const debt = await req('/api/commitments', {
      method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID(), kind: 'debt', title: 'Owe test',
        amountPesewas: 10000, interestPesewas: 1000, interestMode: 'once', dueDate, recurrence: 'flexible' }),
    }, token);
    assert.equal(debt.status, 201);
    const paid = await req(`/api/commitments/${debt.data.id}/confirm`, {
      method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID(), accountId: account.data.id, actualPesewas: 4000 }),
    }, token);
    assert.equal(paid.status, 201);
    const summary = await req('/api/summary', {}, token);
    assert.equal(summary.data.confirmedPesewas, 96000);
    assert.equal(summary.data.reservedPesewas, 7000);
    const reversed = await req(`/api/transactions/${paid.data.id}/reverse`, {
      method: 'POST', body: JSON.stringify({ requestId: crypto.randomUUID() }),
    }, token);
    assert.equal(reversed.status, 201);
    const restored = await req('/api/summary', {}, token);
    assert.equal(restored.data.confirmedPesewas, 100000);
    assert.equal(restored.data.reservedPesewas, 11000);
    const loanBody = { requestId: crypto.randomUUID(), kind: 'debt', title: 'Test borrower',
      debtDirection: 'owed_to_me', loanAccountId: account.data.id, amountPesewas: 5000,
      dueDate, recurrence: 'flexible' };
    const loan = await req('/api/commitments', { method: 'POST', body: JSON.stringify(loanBody) }, token);
    assert.equal(loan.status, 201);
    const replay = await req('/api/commitments', { method: 'POST', body: JSON.stringify(loanBody) }, token);
    assert.equal(replay.data.id, loan.data.id);
    const afterLoan = await req('/api/summary', {}, token);
    assert.equal(afterLoan.data.confirmedPesewas, 95000);
    assert.equal(afterLoan.data.reservedPesewas, 11000);
  });

});
