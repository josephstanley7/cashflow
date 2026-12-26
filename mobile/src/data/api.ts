import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { StatementRow } from './statement-csv';
import { prepareFinancialRequest } from './financial-retry';

function resolveApiBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  }
  if (!__DEV__) {
    return 'https://cashflow-api-nine.vercel.app';
  }
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri && Platform.OS !== 'web') {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:3001`;
    }
  }
  return Platform.OS === 'android' ? 'http://10.0.2.2:3001' : 'http://localhost:3001';
}

export const API_BASE_URL = resolveApiBaseUrl();

export class ApiError extends Error {
  constructor(public readonly code: string, public readonly status: number) {
    super(code);
  }
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
}

export interface AccountItem {
  id: string;
  name: string;
  kind: 'cash' | 'momo' | 'bank' | 'susu' | 'other';
  openingPesewas?: number;
  openingDate?: string;
  balancePesewas: number;
  accessNote: string | null;
}

export interface CommitmentItem {
  id: string;
  kind: 'bill' | 'debt' | 'expected_income' | 'subscription';
  title: string;
  counterparty: string | null;
  amountPesewas: number;
  interestPesewas: number;
  interestMode: 'once' | 'per_repayment' | null;
  debtDirection?: 'i_owe' | 'owed_to_me';
  termMonths?: number;
  dueDate: string;
  recurrence: 'once' | 'monthly' | 'termly' | 'flexible';
  defaultAccountId: string | null;
  snoozedUntil?: string | null;
  status: 'pending' | 'paid' | 'received' | 'dismissed';
}

export interface TransactionEffect {
  accountId: string;
  accountName: string;
  signedPesewas: number;
}

export interface LedgerTransaction {
  id: string;
  kind: 'income' | 'expense' | 'transfer' | 'adjustment' | 'reversal';
  amountPesewas: number;
  financialDate: string;
  category: string | null;
  note: string | null;
  source: string;
  reversedKind?: 'income' | 'expense' | 'transfer' | 'adjustment' | null;
  reversedCategory?: string | null;
  reversed?: boolean;
  effects: TransactionEffect[];
}

export type ImportStatus = 'imported' | 'already_imported' | 'date_out_of_range' | 'possible_duplicate';

export interface SummaryResponse {
  confirmedPesewas: number;
  reservedPesewas: number;
  availablePesewas: number;
  accounts: AccountItem[];
  pendingCommitments: CommitmentItem[];
  recentTransactions: LedgerTransaction[];
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  token?: string | null,
  timeoutMs = 15000
): Promise<T> {
  let prepared: Awaited<ReturnType<typeof prepareFinancialRequest>> | undefined;
  if (token && typeof init.body === 'string') {
    const body = JSON.parse(init.body) as Record<string, unknown>;
    if (typeof body.requestId === 'string') {
      prepared = await prepareFinancialRequest(path, body, token);
      init = { ...init, body: prepared.body };
    }
  }
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers, signal: controller.signal });
    const text = await res.text();
    let data: unknown = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        throw new ApiError('request_failed', res.status);
      }
    }
    if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
      await prepared?.finish().catch(() => {});
    }
    if (!res.ok) {
      const errorCode =
        data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string' && (data as { error: string }).error
          ? (data as { error: string }).error
          : 'request_failed';
      throw new ApiError(errorCode, res.status);
    }
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  register: (body: { email: string; displayName: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: UserProfile }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  googleSignIn: (idToken: string) =>
    request<{ token: string; user: UserProfile }>(
      '/auth/google',
      { method: 'POST', body: JSON.stringify({ idToken }) },
      undefined,
      30000
    ),

  requestPasswordRecovery: (email: string) =>
    request<{ accepted: boolean; message: string }>('/auth/recovery/request', { method: 'POST', body: JSON.stringify({ email }) }),

  completePasswordRecovery: (token: string, password: string) =>
    request<{ changed: boolean }>('/auth/recovery/complete', { method: 'POST', body: JSON.stringify({ token, password }) }),

  getMe: (token: string) => request<UserProfile>('/api/me', {}, token),

  deleteAccount: (token: string, feedback?: { reason: string; details?: string }) =>
    request<{ deleted: boolean }>(
      '/api/account',
      { method: 'DELETE', ...(feedback ? { body: JSON.stringify(feedback) } : {}) },
      token
    ),

  getSummary: (token: string) => request<SummaryResponse>('/api/summary', {}, token),

  getAccounts: (token: string) => request<{ accounts: AccountItem[] }>('/api/accounts', {}, token),

  createAccount: (
    token: string,
    body: {
      requestId: string;
      name: string;
      kind: 'cash' | 'momo' | 'bank' | 'susu' | 'other';
      openingPesewas: number;
      openingDate?: string;
      accessNote?: string | null;
    }
  ) => request<{ id: string; replayed: boolean }>('/api/accounts', { method: 'POST', body: JSON.stringify(body) }, token),

  getAccountDetail: (token: string, id: string) =>
    request<{
      account: AccountItem;
      trail: {
        id: string;
        kind: string;
        amountPesewas: number;
        signedPesewas: number;
        financialDate: string;
        category: string | null;
        note: string | null;
        source: string;
      }[];
    }>(`/api/accounts/${encodeURIComponent(id)}`, {}, token),

  reconcileAccount: (
    token: string,
    id: string,
    body: { requestId: string; observedPesewas: number; reason?: string }
  ) =>
    request<{ id: string; replayed: boolean }>(
      `/api/accounts/${encodeURIComponent(id)}/reconcile`,
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  getTransactions: async (token: string, kind?: string) => {
    const transactions: LedgerTransaction[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const query = `?offset=${offset}${kind ? `&kind=${encodeURIComponent(kind)}` : ''}`;
      const page: { transactions: LedgerTransaction[]; nextOffset?: number | null } = await request(`/api/transactions${query}`, {}, token);
      transactions.push(...page.transactions);
      offset = page.nextOffset ?? null;
    }
    return { transactions };
  },

  postTransaction: (
    token: string,
    body: {
      requestId: string;
      kind: 'income' | 'expense' | 'transfer';
      amountPesewas: number;
      accountId: string;
      destinationId?: string | null;
      category?: string | null;
      note?: string | null;
      financialDate?: string;
    }
  ) =>
    request<{ id: string; replayed: boolean }>(
      '/api/transactions',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  getTransaction: (token: string, id: string) =>
    request<{ transaction: LedgerTransaction }>(`/api/transactions/${encodeURIComponent(id)}`, {}, token),

  updateTransaction: (
    token: string,
    id: string,
    body: {
      requestId: string;
      amountPesewas: number;
      accountId: string;
      destinationId?: string | null;
      category?: string | null;
      note?: string | null;
      financialDate?: string | null;
    }
  ) =>
    request<{ id: string; updated: boolean }>(
      `/api/transactions/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      token
    ),

  deleteTransaction: (token: string, id: string) =>
    request<{ id: string; deleted: boolean }>(`/api/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' }, token),

  reverseTransaction: (token: string, id: string, body: { requestId: string; reopenCommitment?: boolean }) =>
    request<{ id: string; replayed: boolean }>(
      `/api/transactions/${encodeURIComponent(id)}/reverse`,
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  getCommitments: (token: string) => request<{ commitments: CommitmentItem[] }>('/api/commitments', {}, token),

  createCommitment: (
    token: string,
    body: {
      requestId: string;
      kind: 'bill' | 'debt' | 'expected_income' | 'subscription';
      title: string;
      counterparty?: string | null;
      amountPesewas: number;
      interestPesewas?: number;
      interestMode?: 'once' | 'per_repayment' | null;
      debtDirection?: 'i_owe' | 'owed_to_me';
      loanAccountId?: string | null;
      termMonths?: number;
      dueDate: string;
      recurrence?: 'once' | 'monthly' | 'termly' | 'flexible';
      defaultAccountId?: string | null;
    }
  ) =>
    request<{ id: string; replayed: boolean }>(
      '/api/commitments',
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  confirmCommitment: (
    token: string,
    id: string,
    body: { requestId: string; accountId: string; actualPesewas?: number }
  ) =>
    request<{ id: string; replayed: boolean }>(
      `/api/commitments/${encodeURIComponent(id)}/confirm`,
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  snoozeCommitment: (token: string, id: string, days = 1) =>
    request<{ id: string; snoozedUntil: string }>(
      `/api/commitments/${encodeURIComponent(id)}/snooze`,
      { method: 'POST', body: JSON.stringify({ days }) },
      token
    ),

  markCommitmentUnpaid: (token: string, id: string, body: { requestId: string }) =>
    request<{ id: string; replayed: boolean }>(
      `/api/commitments/${encodeURIComponent(id)}/unpaid`,
      { method: 'POST', body: JSON.stringify(body) },
      token
    ),

  updateCommitment: (
    token: string,
    id: string,
    body: {
      title: string;
      amountPesewas: number;
      dueDate: string;
      recurrence: string;
      counterparty?: string | null;
      defaultAccountId?: string | null;
      interestPesewas?: number;
      interestMode?: 'once' | 'per_repayment' | null;
      termMonths?: number;
    }
  ) =>
    request<{ updated: boolean; id: string }>(
      `/api/commitments/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(body) },
      token
    ),

  dismissCommitment: (token: string, id: string) =>
    request<{ dismissed: boolean }>(`/api/commitments/${encodeURIComponent(id)}/dismiss`, { method: 'POST' }, token),

  approveStatement: (
    token: string,
    body: {
      accountId: string;
      fileDigest: string;
      rows: (StatementRow & { acceptPossibleDuplicate?: boolean })[];
    }
  ) =>
    request<{ outcomes: { row: number; status: ImportStatus }[] }>(
      '/api/imports/approve',
      { method: 'POST', body: JSON.stringify(body) },
      token,
      30000
    ),

  exportLedger: (token: string) => request<Record<string, unknown>>('/api/export', {}, token, 30000),

  getCategories: (token: string) =>
    request<{
      expense: { name: string; archived: boolean; isDefault: boolean; isSubscription?: boolean }[];
      income: { name: string; archived: boolean; isDefault: boolean }[];
    }>('/api/categories', {}, token),

  saveCategories: (
    token: string,
    kind: 'expense' | 'income',
    items: { name: string; archived: boolean; isDefault: boolean; isSubscription?: boolean }[]
  ) =>
    request<{
      kind: 'expense' | 'income';
      items: { name: string; archived: boolean; isDefault: boolean; isSubscription?: boolean }[];
    }>(`/api/categories/${kind}`, { method: 'PUT', body: JSON.stringify({ items }) }, token),
};
