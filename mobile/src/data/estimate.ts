import type { CommitmentItem } from './api';

export function reservedItems(items: CommitmentItem[], through: string) {
  return items.filter((item) =>
    (item.kind === 'bill' || item.kind === 'subscription' ||
      (item.kind === 'debt' && item.debtDirection !== 'owed_to_me')) &&
    ((item.kind === 'debt' && item.recurrence === 'flexible') || item.dueDate.slice(0, 10) <= through)
  );
}

export function reservedAmount(item: CommitmentItem) {
  return item.amountPesewas + (item.kind === 'debt' ? item.interestPesewas : 0);
}

export function monthEnd() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
}
