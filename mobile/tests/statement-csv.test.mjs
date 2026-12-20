import assert from 'node:assert/strict';
import test from 'node:test';
import { parseStatementCsv } from '../src/data/statement-csv.ts';

test('reads quoted GHS rows with exact signed pesewas and reports invalid rows', () => {
  const file = '\uFEFFDate,Description,Amount\r\n2026-12-01,"Market, Accra",-4.1\r\n2026-12-02,"Pay\r\nDecember",500.02\r\n2026-02-29,Invalid,1.00\r\n2026-12-03,Too precise,0.001';
  const { rows, errors } = parseStatementCsv(file);
  assert.deepEqual(rows, [
    { row: 2, title: 'Market, Accra', financialDate: '2026-12-01', signedPesewas: -410 },
    { row: 3, title: 'Pay\r\nDecember', financialDate: '2026-12-02', signedPesewas: 50002 },
  ]);
  assert.match(errors[0], /^Row 4:/);
  assert.match(errors[1], /^Row 5:/);
  assert.throws(() => parseStatementCsv('date,amount,description\n2026-12-01,23,Cash'), /three columns/);
  assert.throws(() => parseStatementCsv('Date,Description,Amount\n2026-12-01,"Bad quote,8'), /quoting/);
  assert.equal(parseStatementCsv('Date,Description,Amount\n2026-12-01,Too big,90071992547409.92').rows.length, 0);
});
