import type { PoolClient } from 'pg';
import { withTransaction } from './db.js';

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

function addOneMonthIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const lastDayOfTarget = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDayOfTarget);
  return new Date(Date.UTC(y, m, clampedDay)).toISOString().slice(0, 10);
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

  return withTransaction((client) =>
    withIdempotency(client, userId, requestId, 'create_commitment', async () => {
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
           due_date, recurrence, default_account_id
         ) values ($1, $2, $3, $4, $5, $6, $7, $8::date, $9, $10)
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
        ]
      );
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

      const acc = await client.query(
        `select 1 from public.accounts where id = $1 and user_id = $2 and archived_at is null`,
        [accountId, userId]
      );
      if (!acc.rowCount) throw new DomainError('account_unavailable', 404);

      const amount = input.actualPesewas ?? Number(item.amount_pesewas);
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new DomainError('invalid_amount');

      const txKind = item.kind === 'expected_income' ? 'income' : 'expense';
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

      const nextStatus = item.kind === 'expected_income' ? 'received' : 'paid';
      await client.query(
        `update public.commitments set status = $1, resolved_transaction_id = $2, snoozed_until = null where id = $3 and user_id = $4`,
        [nextStatus, txId, cId, userId]
      );

      if (item.recurrence === 'monthly') {
        const nextDue = addOneMonthIso(item.due_date);
        const nextInterestPesewas = item.interest_mode === 'once' ? 0 : Number(item.interest_pesewas);
        const nextInterestMode = item.interest_mode === 'once' ? null : item.interest_mode;
        await client.query(
          `insert into public.commitments(
             user_id, kind, title, counterparty, amount_pesewas, interest_pesewas, interest_mode,
             due_date, recurrence, default_account_id
           ) values ($1, $2, $3, $4, $5, $6, $7, $8::date, $9, $10)`,
          [
            userId,
            item.kind,
            item.title,
            item.counterparty,
            Number(item.amount_pesewas),
            nextInterestPesewas,
            nextInterestMode,
            nextDue,
            item.recurrence,
            item.default_account_id,
          ]
        );
      }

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

      if (item.recurrence === 'monthly') {
        const nextDue = addOneMonthIso(item.due_date);
        const nextRes = await client.query<{ id: string }>(
          `insert into public.commitments(
             user_id, kind, title, counterparty, amount_pesewas, interest_pesewas, interest_mode,
             due_date, recurrence, default_account_id
           ) values ($1, $2, $3, $4, $5, $6, $7, $8::date, $9, $10)
           returning id`,
          [
            userId,
            item.kind,
            item.title,
            item.counterparty,
            Number(item.amount_pesewas),
            Number(item.interest_pesewas),
            item.interest_mode,
            nextDue,
            item.recurrence,
            item.default_account_id,
          ]
        );
        return nextRes.rows[0].id;
      }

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

  return withTransaction(async (client) => {
    const existing = await client.query<{ kind: string }>(
      `select kind from public.ledger_transactions where id = $1 and user_id = $2 for update`,
      [txId, userId]
    );
    if (!existing.rowCount) throw new DomainError('transaction_not_found', 404);
    const kind = existing.rows[0].kind;
    if (!['income', 'expense', 'transfer'].includes(kind)) {
      throw new DomainError('cannot_edit_system_transaction', 400);
    }

    let destinationId: string | null = null;
    if (kind === 'transfer') {
      destinationId = assertUuid(input.destinationId, 'destinationId');
      if (destinationId === accountId) throw new DomainError('same_transfer_account');
    }

    await lockAccountsForUpdate(client, userId, accountId, destinationId);

    await client.query(`delete from public.account_effects where transaction_id = $1 and user_id = $2`, [txId, userId]);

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

    await client.query(
      `update public.ledger_transactions
       set amount_pesewas = $1, category = $2, note = $3, financial_date = coalesce($4::date, financial_date)
       where id = $5 and user_id = $6`,
      [input.amountPesewas, category, note, financialDate, txId, userId]
    );

    const primarySigned = kind === 'income' ? input.amountPesewas : -input.amountPesewas;
    await client.query(
      `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas) values ($1, $2, $3, $4)`,
      [userId, txId, accountId, primarySigned]
    );
    if (destinationId) {
      await client.query(
        `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas) values ($1, $2, $3, $4)`,
        [userId, txId, destinationId, input.amountPesewas]
      );
    }

    return { id: txId, updated: true };
  });
}

export async function deleteTransaction(userId: string, transactionId: string) {
  const txId = assertUuid(transactionId, 'transactionId');
  return withTransaction(async (client) => {
    const existing = await client.query<{ kind: string; source: string }>(
      `select kind, source from public.ledger_transactions where id = $1 and user_id = $2 for update`,
      [txId, userId]
    );
    if (!existing.rowCount) throw new DomainError('transaction_not_found', 404);
    const { kind, source } = existing.rows[0];
    if (kind === 'adjustment' || kind === 'reversal' || source === 'commitment' || source === 'reconciliation') {
      throw new DomainError('cannot_delete_system_transaction', 400);
    }
    const reversed = await client.query(
      `select 1 from public.ledger_transactions where reversal_of = $1 and user_id = $2`,
      [txId, userId]
    );
    if (reversed.rowCount) {
      throw new DomainError('transaction_has_reversal', 409);
    }
    await client.query(
      `delete from public.ledger_transactions where id = $1 and user_id = $2`,
      [txId, userId]
    );
    return { id: txId, deleted: true };
  });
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

      if (input.reopenCommitment !== false) {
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
        for (const row of reopened.rows) {
          if (row.recurrence !== 'monthly') continue;
          // Confirming a monthly item queued next month's copy. Drop it so reopening does not duplicate the item.
          await client.query(
            `delete from public.commitments
             where user_id = $1 and kind = $2 and title = $3 and due_date = $4::date
               and status = 'pending' and id <> $5`,
            [userId, row.kind, row.title, addOneMonthIso(row.due_date), row.id]
          );
        }
      }

      return revId;
    })
  );
}
