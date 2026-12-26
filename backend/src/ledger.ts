import type { PoolClient } from 'pg';
import { withTransaction } from './db.js';
import { debtPayment, nextOccurrence } from './planning.js';

export class DomainError extends Error {
  constructor(public readonly code: string, public readonly status = 400) {
    super(code);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function assertUuid(val: unknown, field = 'requestId'): string {
  if (typeof val !== 'string' || !UUID_RE.test(val)) {
    throw new DomainError(`invalid_${field}`);
  }
  return val;
}

async function withIdempotency(
  client: PoolClient,
  userId: string,
  requestId: string,
  commandType: string,
  action: () => Promise<string>
): Promise<{ id: string; replayed: boolean }> {
  await client.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [`${userId}:${requestId}`]);

  const existing = await client.query<{ command_type: string; result_id: string }>(
    `select command_type, result_id from public.command_receipts where user_id = $1 and request_id = $2`,
    [userId, requestId]
  );
  if (existing.rowCount && existing.rows[0]) {
    if (existing.rows[0].command_type !== commandType) {
      throw new DomainError('request_id_reused', 409);
    }
    return { id: existing.rows[0].result_id, replayed: true };
  }

  const resultId = await action();
  await client.query(
    `insert into public.command_receipts(user_id, request_id, command_type, result_id) values ($1, $2, $3, $4)`,
    [userId, requestId, commandType, resultId]
  );
  return { id: resultId, replayed: false };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertValidIsoDate(val: unknown, errorCode = 'invalid_date'): string {
  if (typeof val !== 'string' || !DATE_RE.test(val)) throw new DomainError(errorCode);
  const parsed = new Date(`${val}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== val) {
    throw new DomainError(errorCode);
  }
  return val;
}

function normalizeOptionalText(val: unknown, maxLength: number, errorCode: string): string | null {
  if (val === undefined || val === null) return null;
  if (typeof val !== 'string') throw new DomainError(errorCode);
  const trimmed = val.trim();
  if (trimmed.length > maxLength) throw new DomainError(errorCode);
  return trimmed.length > 0 ? trimmed : null;
}

async function lockAccountsForUpdate(
  client: PoolClient,
  userId: string,
  accountId: string,
  destinationId: string | null
): Promise<void> {
  const ids = destinationId ? [accountId, destinationId].sort() : [accountId];
  for (const id of ids) {
    const res = await client.query(
      `select 1 from public.accounts where id = $1 and user_id = $2 and archived_at is null for update`,
      [id, userId]
    );
    if (!res.rowCount) {
      throw new DomainError(id === destinationId ? 'destination_unavailable' : 'account_unavailable', 404);
    }
  }
}

export async function materializeOccurrences(userId: string) {
  await withTransaction(async (client) => {
    await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`series:${userId}`]);
    const latest = await client.query<{
      series_id: string; due: string; anchor_day: number; recurrence: 'monthly' | 'termly';
      term_months: number; status: string; series_stopped: boolean;
    }>(
      `select distinct on (series_id) series_id, due_date::text as due, anchor_day, recurrence,
              term_months, status, series_stopped
       from public.commitments where user_id = $1 and series_id is not null
       order by series_id, due_date desc`, [userId]
    );
    const today = new Date().toISOString().slice(0, 10);
    const horizon = nextOccurrence(today, 12, Number(today.slice(8, 10)));
    for (const row of latest.rows) {
      if (row.series_stopped) continue;
      let due = row.due;
      let status = row.status;
      for (let count = 0; count < 1200; count++) {
        const next = nextOccurrence(due, row.recurrence === 'monthly' ? 1 : row.term_months, row.anchor_day);
        if (status === 'pending' && next > horizon) break;
        await client.query(
          `insert into public.commitments(user_id, kind, title, counterparty, amount_pesewas,
             interest_pesewas, interest_mode, due_date, recurrence, default_account_id,
             debt_direction, series_id, anchor_day, term_months)
           select user_id, kind, title, counterparty, amount_pesewas, interest_pesewas, interest_mode,
             $1::date, recurrence, default_account_id, debt_direction, series_id, anchor_day, term_months
           from public.commitments where user_id = $2 and series_id = $3 and due_date = $4::date
           on conflict (series_id, due_date) where series_id is not null do nothing`,
          [next, userId, row.series_id, due]
        );
        due = next;
        status = 'pending';
      }
    }
  });
}

export async function createAccount(
  userId: string,
  input: {
    requestId: string;
    name: string;
    kind: 'cash' | 'momo' | 'bank' | 'susu' | 'other';
    openingPesewas: number;
    openingDate?: string;
    accessNote?: string | null;
  }
) {
  const requestId = assertUuid(input.requestId);
  if (typeof input.name !== 'string') throw new DomainError('invalid_account_name');
  const name = input.name.trim();
  if (name.length < 1 || name.length > 80) throw new DomainError('invalid_account_name');
  if (!['cash', 'momo', 'bank', 'susu', 'other'].includes(input.kind)) throw new DomainError('invalid_account_kind');
  if (!Number.isSafeInteger(input.openingPesewas) || input.openingPesewas < 0) {
    throw new DomainError('invalid_opening_pesewas');
  }
  let openingDate: string | null = null;
  if (input.openingDate !== undefined && input.openingDate !== null) {
    if (typeof input.openingDate !== 'string' || !DATE_RE.test(input.openingDate)) {
      throw new DomainError('invalid_opening_date');
    }
    const parsedDate = new Date(`${input.openingDate}T00:00:00Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== input.openingDate) {
      throw new DomainError('invalid_opening_date');
    }
    if (input.openingDate > new Date().toISOString().slice(0, 10)) throw new DomainError('invalid_opening_date');
    openingDate = input.openingDate;
  }
  let accessNote: string | null = null;
  if (input.accessNote !== undefined && input.accessNote !== null) {
    if (typeof input.accessNote !== 'string') throw new DomainError('invalid_access_note');
    const trimmedNote = input.accessNote.trim();
    if (trimmedNote.length > 120) throw new DomainError('invalid_access_note');
    accessNote = trimmedNote.length > 0 ? trimmedNote : null;
  }

  return withTransaction((client) =>
    withIdempotency(client, userId, requestId, 'create_account', async () => {
      const dup = await client.query(
        `select 1 from public.accounts where user_id = $1 and lower(trim(name)) = lower($2) and archived_at is null`,
        [userId, name]
      );
      if (dup.rowCount) throw new DomainError('duplicate_account_name', 409);

      const res = await client.query<{ id: string }>(
        `insert into public.accounts(user_id, name, kind, opening_pesewas, opening_date, access_note)
         values ($1, $2, $3, $4, coalesce($5::date, current_date), $6)
         returning id`,
        [userId, name, input.kind, input.openingPesewas, openingDate, accessNote]
      );
      return res.rows[0].id;
    })
  );
}

export async function postTransaction(
  userId: string,
  input: {
    requestId: string;
    kind: 'income' | 'expense' | 'transfer';
    amountPesewas: number;
    financialDate?: string;
    accountId: string;
    destinationId?: string | null;
    category?: string | null;
    note?: string | null;
    source?: 'manual' | 'import' | 'commitment' | 'reconciliation';
  }
) {
  const requestId = assertUuid(input.requestId);
  const accountId = assertUuid(input.accountId, 'accountId');
  if (!['income', 'expense', 'transfer'].includes(input.kind)) throw new DomainError('invalid_transaction_kind');
  if (!Number.isSafeInteger(input.amountPesewas) || input.amountPesewas <= 0) {
    throw new DomainError('invalid_amount');
  }

  let destinationId: string | null = null;
  if (input.kind === 'transfer') {
    destinationId = assertUuid(input.destinationId, 'destinationId');
    if (destinationId === accountId) throw new DomainError('same_transfer_account');
  }
  const financialDate =
    input.financialDate !== undefined && input.financialDate !== null
      ? assertValidIsoDate(input.financialDate, 'invalid_financial_date')
      : null;
  const source = input.source ?? 'manual';
  if (!['manual', 'import', 'commitment', 'reconciliation'].includes(source)) {
    throw new DomainError('invalid_source');
  }
  const category = normalizeOptionalText(input.category, 80, 'invalid_category');
  const note = normalizeOptionalText(input.note, 280, 'invalid_note');

  return withTransaction((client) =>
    withIdempotency(client, userId, requestId, 'post_transaction', async () => {
      await lockAccountsForUpdate(client, userId, accountId, destinationId);

      if (destinationId) {
        const balRes = await client.query<{ balance_pesewas: string }>(
          `select balance_pesewas from public.account_balances where id = $1 and user_id = $2`,
          [accountId, userId]
        );
        const available = Number(balRes.rows[0]?.balance_pesewas ?? 0);
        if (input.amountPesewas > available) {
          throw new DomainError('insufficient_balance', 400);
        }
      }

      const tx = await client.query<{ id: string }>(
        `insert into public.ledger_transactions(user_id, kind, amount_pesewas, financial_date, category, note, source)
         values ($1, $2, $3, coalesce($4::date, current_date), $5, $6, $7)
         returning id`,
        [
          userId,
          input.kind,
          input.amountPesewas,
          financialDate,
          category,
          note,
          source,
        ]
      );
      const txId = tx.rows[0].id;
      const primarySigned = input.kind === 'income' ? input.amountPesewas : -input.amountPesewas;
      await client.query(
        `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas)
         values ($1, $2, $3, $4)`,
        [userId, txId, accountId, primarySigned]
      );
      if (destinationId) {
        await client.query(
          `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas)
           values ($1, $2, $3, $4)`,
          [userId, txId, destinationId, input.amountPesewas]
        );
      }
      return txId;
    })
  );
}

export async function createCommitment(
  userId: string,
  input: {
    requestId: string;
    kind: 'bill' | 'debt' | 'expected_income' | 'subscription';
    title: string;
    counterparty?: string | null;
    amountPesewas: number;
    interestPesewas?: number;
    interestMode?: 'once' | 'per_repayment' | null;
    dueDate: string;
    recurrence?: 'once' | 'monthly' | 'termly' | 'flexible';
    defaultAccountId?: string | null;
    debtDirection?: 'i_owe' | 'owed_to_me';
    loanAccountId?: string | null;
    termMonths?: number;
  }
) {
  const requestId = assertUuid(input.requestId);
  const title = (input.title || '').trim();
  if (title.length < 1 || title.length > 120) throw new DomainError('invalid_title');
  if (!['bill', 'debt', 'expected_income', 'subscription'].includes(input.kind)) {
    throw new DomainError('invalid_commitment_kind');
  }
  if (!Number.isSafeInteger(input.amountPesewas) || input.amountPesewas <= 0) throw new DomainError('invalid_amount');
  const interestPesewas = input.interestPesewas ?? 0;
  if (!Number.isSafeInteger(interestPesewas) || interestPesewas < 0) throw new DomainError('invalid_interest');
  const interestMode = input.interestMode ?? null;
  if (interestMode !== null && !['once', 'per_repayment'].includes(interestMode)) {
    throw new DomainError('invalid_interest_mode');
  }
  if (
    input.recurrence !== undefined &&
    input.recurrence !== null &&
    !['once', 'monthly', 'termly', 'flexible'].includes(input.recurrence)
  ) {
    throw new DomainError('invalid_recurrence');
  }
  const dueDate = assertValidIsoDate(input.dueDate, 'invalid_due_date');
  const defaultAccountId = input.defaultAccountId ? assertUuid(input.defaultAccountId, 'defaultAccountId') : null;
  const recurrence = input.kind === 'subscription' ? 'monthly' : (input.recurrence ?? 'once');
  const debtDirection = input.debtDirection ?? 'i_owe';
  if (!['i_owe', 'owed_to_me'].includes(debtDirection)) throw new DomainError('invalid_debt_direction');
  const termMonths = input.termMonths ?? 3;
  if (!Number.isInteger(termMonths) || termMonths < 1 || termMonths > 12) throw new DomainError('invalid_term_months');
  const loanAccountId = input.loanAccountId ? assertUuid(input.loanAccountId, 'loanAccountId') : null;
  if (input.kind === 'debt' && debtDirection === 'owed_to_me' && !loanAccountId) {
    throw new DomainError('loan_account_required');
  }

  return withTransaction((client) =>
    withIdempotency(client, userId, requestId, 'create_commitment', async () => {
      let loanTransactionId: string | null = null;
      if (input.kind === 'debt' && debtDirection === 'owed_to_me' && loanAccountId) {
        await lockAccountsForUpdate(client, userId, loanAccountId, null);
        const balance = await client.query<{ balance_pesewas: string }>(
          'select balance_pesewas from public.account_balances where id = $1 and user_id = $2',
          [loanAccountId, userId]
        );
        if (Number(balance.rows[0]?.balance_pesewas ?? 0) < input.amountPesewas) throw new DomainError('insufficient_balance');
        const loan = await client.query<{ id: string }>(
          `insert into public.ledger_transactions(user_id, kind, amount_pesewas, financial_date, category, note, source)
           values ($1, 'expense', $2, current_date, 'Loan given', $3, 'commitment') returning id`,
          [userId, input.amountPesewas, title]
        );
        loanTransactionId = loan.rows[0].id;
        await client.query(
          'insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas) values ($1, $2, $3, $4)',
          [userId, loan.rows[0].id, loanAccountId, -input.amountPesewas]
        );
      }
      if (defaultAccountId) {
        const acc = await client.query(
          `select 1 from public.accounts where id = $1 and user_id = $2 and archived_at is null`,
          [defaultAccountId, userId]
        );
        if (!acc.rowCount) throw new DomainError('account_unavailable', 404);
      }

      const res = await client.query<{ id: string }>(
        `insert into public.commitments(
           user_id, kind, title, counterparty, amount_pesewas, interest_pesewas, interest_mode,
           due_date, recurrence, default_account_id, debt_direction, series_id, anchor_day, term_months
         ) values ($1, $2, $3, $4, $5, $6, $7, $8::date, $9, $10, $11,
           case when $9 in ('monthly', 'termly') then gen_random_uuid() else null end,
           extract(day from $8::date)::integer, $12)
         returning id`,
        [
          userId,
          input.kind,
          title,
          input.counterparty ?? null,
          input.amountPesewas,
          interestPesewas,
          interestMode,
          dueDate,
          recurrence,
          defaultAccountId,
          debtDirection,
          termMonths,
        ]
      );
      if (loanTransactionId) {
        await client.query('update public.commitments set loan_transaction_id = $1 where id = $2 and user_id = $3',
          [loanTransactionId, res.rows[0].id, userId]);
      }
      return res.rows[0].id;
    })
  );
}

export async function confirmCommitment(
  userId: string,
  commitmentId: string,
  input: { requestId: string; accountId: string; actualPesewas?: number; financialDate?: string }
) {
  const requestId = assertUuid(input.requestId);
  const cId = assertUuid(commitmentId, 'commitmentId');
  const accountId = assertUuid(input.accountId, 'accountId');
  const financialDate =
    input.financialDate !== undefined && input.financialDate !== null
      ? assertValidIsoDate(input.financialDate, 'invalid_financial_date')
      : null;

  return withTransaction((client) =>
    withIdempotency(client, userId, requestId, 'confirm_commitment', async () => {
      const rowRes = await client.query<{
        id: string;
        kind: 'bill' | 'debt' | 'expected_income' | 'subscription';
        title: string;
        counterparty: string | null;
        amount_pesewas: string;
        interest_pesewas: string;
        interest_mode: 'once' | 'per_repayment' | null;
        due_date: string;
        recurrence: 'once' | 'monthly' | 'termly' | 'flexible';
        default_account_id: string | null;
        status: string;
        debt_direction: 'i_owe' | 'owed_to_me';
      }>(
        `select id, kind, title, counterparty, amount_pesewas, interest_pesewas, interest_mode,
                due_date::text as due_date, recurrence, default_account_id, status, debt_direction
         from public.commitments where id = $1 and user_id = $2 for update`,
        [cId, userId]
      );
      if (!rowRes.rowCount) throw new DomainError('commitment_not_found', 404);
      const item = rowRes.rows[0];
      if (item.status !== 'pending') throw new DomainError('commitment_already_resolved', 409);
      if (item.interest_mode !== null && !['once', 'per_repayment'].includes(item.interest_mode)) {
        throw new DomainError('invalid_interest_mode');
      }
      if (!['once', 'monthly', 'termly', 'flexible'].includes(item.recurrence)) {
        throw new DomainError('invalid_recurrence');
      }

      const acc = await client.query(
        `select 1 from public.accounts where id = $1 and user_id = $2 and archived_at is null`,
        [accountId, userId]
      );
      if (!acc.rowCount) throw new DomainError('account_unavailable', 404);

      const principal = Number(item.amount_pesewas);
      const interest = Number(item.interest_pesewas);
      const payment = item.kind === 'debt' ? debtPayment(principal, interest, item.interest_mode, input.actualPesewas) : null;
      if (item.kind === 'debt' && !payment) throw new DomainError('invalid_debt_payment');
      const amount = payment?.paid ?? input.actualPesewas ?? principal;
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new DomainError('invalid_amount');

      const txKind = item.kind === 'expected_income' || (item.kind === 'debt' && item.debt_direction === 'owed_to_me') ? 'income' : 'expense';
      const category =
        item.kind === 'debt' ? 'Debt repayment' : item.kind === 'subscription' ? 'Subscription' : item.title;
      const tx = await client.query<{ id: string }>(
        `insert into public.ledger_transactions(user_id, kind, amount_pesewas, financial_date, category, note, source)
         values ($1, $2, $3, coalesce($4::date, current_date), $5, $6, 'commitment')
         returning id`,
        [userId, txKind, amount, financialDate, category, item.title]
      );
      const txId = tx.rows[0].id;
      await client.query(
        `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas)
         values ($1, $2, $3, $4)`,
        [userId, txId, accountId, txKind === 'income' ? amount : -amount]
      );

      if (payment) {
        await client.query(
          'insert into public.debt_payments(transaction_id, commitment_id, principal_pesewas, interest_pesewas) values ($1, $2, $3, $4)',
          [txId, cId, principal - payment.principalRemaining, interest]
        );
        await client.query(
          'update public.commitments set amount_pesewas = $1, interest_pesewas = $2 where id = $3 and user_id = $4',
          [payment.principalRemaining, payment.interestRemaining, cId, userId]
        );
        if (payment.principalRemaining > 0) return txId;
      }

      const nextStatus = txKind === 'income' ? 'received' : 'paid';
      await client.query(
        `update public.commitments set status = $1, resolved_transaction_id = $2, snoozed_until = null where id = $3 and user_id = $4`,
        [nextStatus, txId, cId, userId]
      );

      return txId;
    })
  );
}

export async function snoozeCommitment(userId: string, commitmentId: string, days = 1) {
  const cId = assertUuid(commitmentId, 'commitmentId');
  const clampedDays = Math.min(14, Math.max(1, Math.trunc(days)));
  return withTransaction(async (client) => {
    const res = await client.query<{ id: string; snoozed_until: string }>(
      `update public.commitments
       set snoozed_until = (current_date + $3::int)
       where id = $1 and user_id = $2 and status = 'pending'
       returning id, snoozed_until::text as snoozed_until`,
      [cId, userId, clampedDays]
    );
    if (!res.rowCount) throw new DomainError('commitment_not_found', 404);
    return { id: res.rows[0].id, snoozedUntil: res.rows[0].snoozed_until };
  });
}

export async function updateCommitment(userId: string, id: string, input: {
  title: string; amountPesewas: number; dueDate: string; recurrence: 'once' | 'monthly' | 'termly' | 'flexible';
  counterparty?: string | null; interestPesewas?: number; interestMode?: 'once' | 'per_repayment' | null;
  termMonths?: number; defaultAccountId?: string | null;
}) {
  const cId = assertUuid(id, 'commitmentId');
  const due = assertValidIsoDate(input.dueDate);
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const interest = input.interestPesewas ?? 0;
  const months = input.termMonths ?? 3;
  const accountId = input.defaultAccountId ? assertUuid(input.defaultAccountId, 'defaultAccountId') : null;
  if (!title || title.length > 120 || !Number.isSafeInteger(input.amountPesewas) || input.amountPesewas <= 0 ||
      !Number.isSafeInteger(interest) || interest < 0 || !Number.isInteger(months) || months < 1 || months > 12 ||
      !['once', 'monthly', 'termly', 'flexible'].includes(input.recurrence) ||
      (input.interestMode != null && !['once', 'per_repayment'].includes(input.interestMode))) {
    throw new DomainError('invalid_commitment_update');
  }
  return withTransaction(async (client) => {
    const row = await client.query<{ series_id: string | null; due: string; kind: string }>(
      'select series_id, due_date::text as due, kind from public.commitments where id = $1 and user_id = $2 and status = \'pending\' for update',
      [cId, userId]
    );
    if (!row.rows[0]) throw new DomainError('commitment_not_found', 404);
    const current = row.rows[0];
    if (accountId) await lockAccountsForUpdate(client, userId, accountId, null);
    if (current.series_id) {
      await client.query(
        "delete from public.commitments where user_id = $1 and series_id = $2 and due_date > $3::date and status = 'pending'",
        [userId, current.series_id, current.due]
      );
    }
    await client.query(
      `update public.commitments set title = $1, amount_pesewas = $2, due_date = $3::date,
       recurrence = $4, counterparty = $5, interest_pesewas = case when kind = 'debt' then $6 else interest_pesewas end,
       interest_mode = case when kind = 'debt' then $7 else interest_mode end, term_months = $8,
       anchor_day = extract(day from $3::date)::integer, series_stopped = false, default_account_id = $11,
       series_id = case when $4 in ('monthly', 'termly') then coalesce(series_id, gen_random_uuid()) else null end
       where id = $9 and user_id = $10`,
      [title, input.amountPesewas, due, input.recurrence, input.counterparty ?? null, interest, input.interestMode ?? null, months, cId, userId, accountId]
    );
    return { id: cId, updated: true };
  });
}

export async function markCommitmentUnpaid(
  userId: string,
  commitmentId: string,
  input: { requestId: string }
) {
  const requestId = assertUuid(input.requestId);
  const cId = assertUuid(commitmentId, 'commitmentId');

  return withTransaction((client) =>
    withIdempotency(client, userId, requestId, 'unpaid_commitment', async () => {
      const rowRes = await client.query<{
        id: string;
        kind: 'bill' | 'debt' | 'expected_income' | 'subscription';
        title: string;
        counterparty: string | null;
        amount_pesewas: string;
        interest_pesewas: string;
        interest_mode: 'once' | 'per_repayment' | null;
        due_date: string;
        recurrence: 'once' | 'monthly' | 'termly' | 'flexible';
        default_account_id: string | null;
        status: string;
      }>(
        `select id, kind, title, counterparty, amount_pesewas, interest_pesewas, interest_mode,
                due_date::text as due_date, recurrence, default_account_id, status
         from public.commitments where id = $1 and user_id = $2 for update`,
        [cId, userId]
      );
      if (!rowRes.rowCount) throw new DomainError('commitment_not_found', 404);
      const item = rowRes.rows[0];
      if (item.status !== 'pending') throw new DomainError('commitment_already_resolved', 409);
      if (item.interest_mode !== null && !['once', 'per_repayment'].includes(item.interest_mode)) {
        throw new DomainError('invalid_interest_mode');
      }
      if (!['once', 'monthly', 'termly', 'flexible'].includes(item.recurrence)) {
        throw new DomainError('invalid_recurrence');
      }

      await client.query(
        `update public.commitments set status = 'dismissed', snoozed_until = null where id = $1 and user_id = $2`,
        [cId, userId]
      );

      return cId;
    })
  );
}

export async function reconcileAccount(
  userId: string,
  accountId: string,
  input: { requestId: string; observedPesewas: number; reason?: string | null }
) {
  const requestId = assertUuid(input.requestId);
  const accId = assertUuid(accountId, 'accountId');
  if (!Number.isSafeInteger(input.observedPesewas)) throw new DomainError('invalid_observed_pesewas');

  return withTransaction((client) =>
    withIdempotency(client, userId, requestId, 'reconcile_account', async () => {
      await lockAccountsForUpdate(client, userId, accId, null);

      const balRes = await client.query<{ balance_pesewas: string }>(
        `select balance_pesewas from public.account_balances where id = $1 and user_id = $2 and archived_at is null`,
        [accId, userId]
      );
      if (!balRes.rowCount) throw new DomainError('account_unavailable', 404);
      const recorded = Number(balRes.rows[0].balance_pesewas);
      const diff = input.observedPesewas - recorded;

      let adjustmentTxId: string | null = null;
      if (diff !== 0) {
        const tx = await client.query<{ id: string }>(
          `insert into public.ledger_transactions(user_id, kind, amount_pesewas, financial_date, category, note, source)
           values ($1, 'adjustment', $2, current_date, 'Reconciliation', $3, 'reconciliation')
           returning id`,
          [userId, Math.abs(diff), input.reason || 'Balance reconciliation adjustment']
        );
        adjustmentTxId = tx.rows[0].id;
        await client.query(
          `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas)
           values ($1, $2, $3, $4)`,
          [userId, adjustmentTxId, accId, diff]
        );
      }

      const rec = await client.query<{ id: string }>(
        `insert into public.reconciliations(user_id, account_id, observed_pesewas, recorded_pesewas, difference_pesewas, adjustment_transaction_id, reason)
         values ($1, $2, $3, $4, $5, $6, $7)
         returning id`,
        [userId, accId, input.observedPesewas, recorded, diff, adjustmentTxId, input.reason ?? null]
      );
      return rec.rows[0].id;
    })
  );
}

export async function updateTransaction(
  userId: string,
  transactionId: string,
  input: {
    requestId: string;
    amountPesewas: number;
    accountId: string;
    destinationId?: string | null;
    category?: string | null;
    note?: string | null;
    financialDate?: string | null;
  }
) {
  const txId = assertUuid(transactionId, 'transactionId');
  const accountId = assertUuid(input.accountId, 'accountId');
  if (!Number.isSafeInteger(input.amountPesewas) || input.amountPesewas <= 0) {
    throw new DomainError('invalid_amount');
  }
  const financialDate =
    input.financialDate !== undefined && input.financialDate !== null
      ? assertValidIsoDate(input.financialDate, 'invalid_financial_date')
      : null;
  const category = normalizeOptionalText(input.category, 80, 'invalid_category');
  const note = normalizeOptionalText(input.note, 280, 'invalid_note');

  const requestId = assertUuid(input.requestId);
  return withTransaction((client) => withIdempotency(client, userId, requestId, 'correct_transaction', async () => {
    const existing = await client.query<{ kind: string; source: string; amount_pesewas: string; financial_date: string }>(
      `select kind, source, amount_pesewas, financial_date::text from public.ledger_transactions where id = $1 and user_id = $2 for update`,
      [txId, userId]
    );
    if (!existing.rowCount) throw new DomainError('transaction_not_found', 404);
    const kind = existing.rows[0].kind;
    if (!['income', 'expense', 'transfer'].includes(kind)) {
      throw new DomainError('cannot_edit_system_transaction', 400);
    }
    if (['commitment', 'reconciliation'].includes(existing.rows[0].source)) throw new DomainError('cannot_edit_system_transaction');
    const already = await client.query('select 1 from public.ledger_transactions where reversal_of = $1 and user_id = $2', [txId, userId]);
    if (already.rowCount) throw new DomainError('transaction_already_reversed', 409);

    let destinationId: string | null = null;
    if (kind === 'transfer') {
      destinationId = assertUuid(input.destinationId, 'destinationId');
      if (destinationId === accountId) throw new DomainError('same_transfer_account');
    }

    await lockAccountsForUpdate(client, userId, accountId, destinationId);

    const oldEffects = await client.query<{ account_id: string; signed_pesewas: string }>(
      'select account_id, signed_pesewas from public.account_effects where transaction_id = $1 and user_id = $2', [txId, userId]
    );
    for (const effect of oldEffects.rows) {
      await client.query('select 1 from public.accounts where id = $1 and user_id = $2 for update', [effect.account_id, userId]);
    }
    const reversal = await client.query<{ id: string }>(
      `insert into public.ledger_transactions(user_id, kind, amount_pesewas, financial_date, category, note, source, reversal_of)
       values ($1, 'reversal', $2, $3, 'Reversal', 'Correction of transaction', $4, $5) returning id`,
      [userId, existing.rows[0].amount_pesewas, existing.rows[0].financial_date, existing.rows[0].source, txId]
    );
    for (const effect of oldEffects.rows) {
      await client.query(
        'insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas) values ($1, $2, $3, $4)',
        [userId, reversal.rows[0].id, effect.account_id, -Number(effect.signed_pesewas)]
      );
    }

    if (destinationId) {
      const balRes = await client.query<{ balance_pesewas: string }>(
        `select balance_pesewas from public.account_balances where id = $1 and user_id = $2`,
        [accountId, userId]
      );
      const available = Number(balRes.rows[0]?.balance_pesewas ?? 0);
      if (input.amountPesewas > available) {
        throw new DomainError('insufficient_balance', 400);
      }
    }

    const replacement = await client.query<{ id: string }>(
      `insert into public.ledger_transactions(user_id, kind, amount_pesewas, category, note, financial_date, source, correction_of)
       values ($1, $2, $3, $4, $5, coalesce($6::date, $7::date), $8, $9) returning id`,
      [userId, kind, input.amountPesewas, category, note, financialDate, existing.rows[0].financial_date, existing.rows[0].source, txId]
    );
    const replacementId = replacement.rows[0].id;

    const primarySigned = kind === 'income' ? input.amountPesewas : -input.amountPesewas;
    await client.query(
      `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas) values ($1, $2, $3, $4)`,
      [userId, replacementId, accountId, primarySigned]
    );
    if (destinationId) {
      await client.query(
        `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas) values ($1, $2, $3, $4)`,
        [userId, replacementId, destinationId, input.amountPesewas]
      );
    }

    return replacementId;
  }));
}

export async function deleteTransaction(userId: string, transactionId: string) {
  const txId = assertUuid(transactionId, 'transactionId');
  const check = await withTransaction(async (client) => {
    const result = await client.query<{ source: string; kind: string }>(
      'select source, kind from public.ledger_transactions where id = $1 and user_id = $2', [txId, userId]
    );
    if (!result.rows[0]) throw new DomainError('transaction_not_found', 404);
    if (result.rows[0].source === 'commitment' || result.rows[0].kind === 'adjustment' || result.rows[0].kind === 'reversal') {
      throw new DomainError('cannot_delete_system_transaction');
    }
  });
  void check;
  await reverseTransaction(userId, txId, { requestId: txId, reopenCommitment: false });
  return { id: txId, deleted: true };
}

export async function reverseTransaction(
  userId: string,
  transactionId: string,
  input: { requestId: string; reopenCommitment?: boolean }
) {
  const requestId = assertUuid(input.requestId);
  const txId = assertUuid(transactionId, 'transactionId');

  return withTransaction((client) =>
    withIdempotency(client, userId, requestId, 'reverse_transaction', async () => {
      const existing = await client.query<{
        kind: string;
        amount_pesewas: string;
        category: string | null;
        note: string | null;
        source: string;
      }>(
        `select kind, amount_pesewas, category, note, source
         from public.ledger_transactions
         where id = $1 and user_id = $2 for update`,
        [txId, userId]
      );
      if (!existing.rowCount) throw new DomainError('transaction_not_found', 404);
      const orig = existing.rows[0];
      if (orig.kind === 'reversal') {
        throw new DomainError('cannot_reverse_reversal', 400);
      }

      const already = await client.query(
        `select 1 from public.ledger_transactions where reversal_of = $1 and user_id = $2`,
        [txId, userId]
      );
      if (already.rowCount) {
        throw new DomainError('transaction_already_reversed', 409);
      }
      const loan = await client.query<{ id: string }>(
        'select id from public.commitments where loan_transaction_id = $1 and user_id = $2 for update', [txId, userId]
      );
      if (loan.rows[0]) {
        const activePayments = await client.query(
          `select 1 from public.debt_payments p where p.commitment_id = $1
           and not exists (select 1 from public.ledger_transactions r where r.reversal_of = p.transaction_id and r.user_id = $2)`,
          [loan.rows[0].id, userId]
        );
        if (activePayments.rowCount) throw new DomainError('reverse_repayments_first', 409);
        await client.query("update public.commitments set status = 'dismissed' where id = $1 and user_id = $2", [loan.rows[0].id, userId]);
      }

      const effectsRes = await client.query<{ account_id: string; signed_pesewas: string }>(
        `select account_id, signed_pesewas from public.account_effects where transaction_id = $1 and user_id = $2`,
        [txId, userId]
      );
      const accountIds = Array.from(new Set(effectsRes.rows.map((e) => e.account_id))).sort();
      for (const accId of accountIds) {
        await client.query(`select 1 from public.accounts where id = $1 and user_id = $2 for update`, [accId, userId]);
      }

      const revNote = `Reversal of ${orig.note || orig.category || orig.kind}`.slice(0, 280);
      const revTx = await client.query<{ id: string }>(
        `insert into public.ledger_transactions(user_id, kind, amount_pesewas, financial_date, category, note, source, reversal_of)
         values ($1, 'reversal', $2, current_date, 'Reversal', $3, $4, $5)
         returning id`,
        [userId, Number(orig.amount_pesewas), revNote, orig.source, txId]
      );
      const revId = revTx.rows[0].id;

      for (const eff of effectsRes.rows) {
        await client.query(
          `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas)
           values ($1, $2, $3, $4)`,
          [userId, revId, eff.account_id, -Number(eff.signed_pesewas)]
        );
      }

      if (input.reopenCommitment !== false || orig.source === 'commitment') {
        const debt = await client.query<{ commitment_id: string; principal_pesewas: string; interest_pesewas: string }>(
          `select p.commitment_id, p.principal_pesewas, p.interest_pesewas
           from public.debt_payments p join public.commitments c on c.id = p.commitment_id
           where p.transaction_id = $1 and c.user_id = $2`, [txId, userId]
        );
        if (debt.rows[0]) {
          const p = debt.rows[0];
          await client.query(
            `update public.commitments set amount_pesewas = amount_pesewas + $1::bigint,
             interest_pesewas = case when interest_mode = 'per_repayment' then greatest(interest_pesewas, $2::bigint) else interest_pesewas + $2::bigint end,
             status = 'pending', resolved_transaction_id = null where id = $3 and user_id = $4`,
            [p.principal_pesewas, p.interest_pesewas, p.commitment_id, userId]
          );
        }
        const reopened = await client.query<{
          id: string;
          kind: string;
          title: string;
          due_date: string;
          recurrence: string;
        }>(
          `update public.commitments
           set status = 'pending', resolved_transaction_id = null
           where resolved_transaction_id = $1 and user_id = $2
           returning id, kind, title, due_date::text as due_date, recurrence`,
          [txId, userId]
        );
      }

      return revId;
    })
  );
}
