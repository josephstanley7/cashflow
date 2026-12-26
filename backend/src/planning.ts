export function nextOccurrence(date: string, months: number, anchorDay: number): string {
  const [year, month] = date.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(anchorDay, last));
  return target.toISOString().slice(0, 10);
}

export function debtPayment(
  principal: number, interest: number, mode: 'once' | 'per_repayment' | null,
  actual?: number
) {
  const due = principal + interest;
  const paid = actual ?? due;
  if (![principal, interest, paid, due].every(Number.isSafeInteger) ||
      principal <= 0 || interest < 0 || paid <= interest || paid > due) {
    return null;
  }
  const principalPaid = paid - interest;
  return {
    paid,
    principalRemaining: principal - principalPaid,
    interestRemaining: mode === 'per_repayment' && principal - principalPaid > 0 ? interest : 0,
  };
}
