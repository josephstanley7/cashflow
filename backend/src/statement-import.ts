import { createHash } from 'node:crypto';
import { withTransaction } from './db.js';
import { assertUuid, DomainError } from './ledger.js';

type ImportRow = {
  row: number;
  title: string;
  financialDate: string;
  signedPesewas: number;
  acceptPossibleDuplicate?: boolean;
};

function isImportRow(value: unknown): value is ImportRow {
  if (!value || typeof value !== 'object') return false;
  const row = value as ImportRow;
  if (!Number.isInteger(row.row) || row.row < 2 || row.row > 501 ||
      typeof row.title !== 'string' || !row.title.trim() || row.title.length > 160 || row.title.includes('\0') ||
      !Number.isSafeInteger(row.signedPesewas) || row.signedPesewas === 0 ||
      typeof row.financialDate !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(row.financialDate) ||
      (row.acceptPossibleDuplicate !== undefined && typeof row.acceptPossibleDuplicate !== 'boolean')) return false;
  const date = new Date(row.financialDate + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === row.financialDate;
}

export async function approveStatement(userId: string, input: unknown) {
  if (!input || typeof input !== 'object') throw new DomainError('invalid_statement');
  const { accountId: requestedAccount, fileDigest, rows } = input as Record<string, unknown>;
  const accountId = assertUuid(requestedAccount, 'accountId').toLowerCase();
  if (typeof fileDigest !== 'string' || !/^[a-f0-9]{64}$/.test(fileDigest) ||
      !Array.isArray(rows) || !rows.length || rows.length > 500 || !rows.every(isImportRow) ||
      new Set(rows.map((row) => row.row)).size !== rows.length) throw new DomainError('invalid_statement');

  return withTransaction(async (client) => {
    const account = await client.query<{ opening_date: string; today: string }>(
      `select opening_date::text, current_date::text as today from public.accounts
       where id = $1 and user_id = $2 and archived_at is null for update`,
      [accountId, userId]
    );
    const dates = account.rows[0];
    if (!dates) throw new DomainError('account_unavailable', 404);

    const outcomes: { row: number; status: 'imported' | 'already_imported' | 'date_out_of_range' | 'possible_duplicate' }[] = [];
    const toPost = [];
    for (const row of rows) {
      const requestId = createHash('sha256').update(`statement:v1:${accountId}:${fileDigest}:${row.row}`).digest('hex').slice(0, 32);
      const receipt = await client.query(
        `select 1 from public.command_receipts where user_id = $1 and request_id = $2 and command_type = 'import_statement_row'`,
        [userId, requestId]
      );
      if (receipt.rowCount) {
        outcomes.push({ row: row.row, status: 'already_imported' });
        continue;
      }
      if (row.financialDate <= dates.opening_date || row.financialDate > dates.today) {
        outcomes.push({ row: row.row, status: 'date_out_of_range' });
        continue;
      }
      if (!row.acceptPossibleDuplicate) {
        const match = await client.query(
          `select 1 from public.account_effects e
           join public.ledger_transactions t on t.id = e.transaction_id and t.user_id = e.user_id
           where e.user_id = $1 and e.account_id = $2 and e.signed_pesewas = $3 and t.financial_date = $4
           limit 1`,
          [userId, accountId, row.signedPesewas, row.financialDate]
        );
        if (match.rowCount) {
          outcomes.push({ row: row.row, status: 'possible_duplicate' });
          continue;
        }
      }
      toPost.push({ row, requestId });
    }

    for (const { row, requestId } of toPost) {
      const result = await client.query<{ id: string }>(
        `insert into public.ledger_transactions(user_id, kind, amount_pesewas, financial_date, note, source)
         values ($1, $2, $3, $4, $5, 'import') returning id`,
        [userId, row.signedPesewas < 0 ? 'expense' : 'income', Math.abs(row.signedPesewas), row.financialDate, row.title.trim()]
      );
      const id = result.rows[0].id;
      await client.query(
        `insert into public.account_effects(user_id, transaction_id, account_id, signed_pesewas) values ($1, $2, $3, $4)`,
        [userId, id, accountId, row.signedPesewas]
      );
      await client.query(
        `insert into public.command_receipts(user_id, request_id, command_type, result_id) values ($1, $2, 'import_statement_row', $3)`,
        [userId, requestId, id]
      );
      outcomes.push({ row: row.row, status: 'imported' });
    }
    return { outcomes };
  });
}
