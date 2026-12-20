import Papa from 'papaparse';

export type StatementRow = {
  row: number;
  title: string;
  financialDate: string;
  signedPesewas: number;
};

export function parseStatementCsv(text: string) {
  if (/[\u0000\uFFFD]/.test(text)) throw new Error('Choose a UTF-8 CSV file.');
  const result = Papa.parse<string[]>(text, { delimiter: ',', skipEmptyLines: 'greedy' });
  if (result.errors.length) throw new Error('The CSV could not be read. Check the quoting and commas.');
  const [header, ...records] = result.data;
  if (header?.map((cell) => cell.trim().toLowerCase()).join(',') !== 'date,description,amount') {
    throw new Error('The CSV needs three columns in this order: Date, Description, Amount.');
  }
  if (!records.length || records.length > 500) throw new Error('Choose a CSV with 1 to 500 transactions.');

  const rows: StatementRow[] = [];
  const errors: string[] = [];
  for (const [index, record] of records.entries()) {
    const row = index + 2;
    const [financialDate, title, amount] = record.map((cell) => cell.trim());
    const date = new Date(financialDate + 'T00:00:00Z');
    if (record.length !== 3 || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(financialDate) ||
        !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== financialDate ||
        !title || title.length > 160 || !/^[-+]?\d+(\.\d{1,2})?$/.test(amount)) {
      errors.push(`Row ${row}: Check the date, description and amount.`);
      continue;
    }
    const [cedis, fraction = ''] = amount.replace(/^[-+]/, '').split('.');
    const signedPesewas = Number(cedis + fraction.padEnd(2, '0')) * (amount.startsWith('-') ? -1 : 1);
    if (!Number.isSafeInteger(signedPesewas) || !signedPesewas) {
      errors.push(`Row ${row}: Enter a non-zero amount within the supported range.`);
      continue;
    }
    rows.push({ row, financialDate, title, signedPesewas });
  }
  return { rows, errors };
}
