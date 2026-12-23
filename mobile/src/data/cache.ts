import * as SQLite from 'expo-sqlite';
import type { SummaryResponse } from './api';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('cashflow_cache.db');
      await db.execAsync(`
        create table if not exists kv_cache (
          key text primary key not null,
          payload text not null,
          updated_at text not null
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function saveCachedSummary(userId: string, summary: SummaryResponse): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `insert into kv_cache(key, payload, updated_at) values (?, ?, ?)
     on conflict(key) do update set payload = excluded.payload, updated_at = excluded.updated_at`,
    [`summary:${userId}`, JSON.stringify(summary), new Date().toISOString()]
  );
}

export async function loadCachedSummary(
  userId: string
): Promise<{ summary: SummaryResponse; updatedAt: string } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload: string; updated_at: string }>(
    `select payload, updated_at from kv_cache where key = ?`,
    [`summary:${userId}`]
  );
  if (!row) return null;
  try {
    return { summary: JSON.parse(row.payload) as SummaryResponse, updatedAt: row.updated_at };
  } catch {
    return null;
  }
}

export async function clearCache(): Promise<void> {
  const db = await getDb();
  await db.runAsync(`delete from kv_cache where key like 'summary:%'`);
}

export interface CategoryItem {
  name: string;
  archived: boolean;
  isDefault: boolean;
  isSubscription?: boolean;
}

const DEFAULT_EXPENSE = [
  'Food & groceries',
  'Transport',
  'Utilities & internet',
  'Airtime & data',
  'Rent & housing',
  'Health',
  'Shopping',
];

const DEFAULT_INCOME = ['Salary', 'Business', 'Gift', 'Freelance', 'Refund', 'Allowance'];

function defaultCategoriesFor(kind: 'expense' | 'income'): CategoryItem[] {
  const list = kind === 'income' ? DEFAULT_INCOME : DEFAULT_EXPENSE;
  return list.map((name) => ({ name, archived: false, isDefault: true }));
}

function categoriesKey(kind: 'expense' | 'income', userId?: string): string {
  return `categories_v2:${userId ?? 'anon'}:${kind}`;
}

export async function getCategories(kind: 'expense' | 'income', userId?: string): Promise<CategoryItem[]> {
  const db = await getDb();
  const scopedKey = categoriesKey(kind, userId);
  const row = await db.getFirstAsync<{ payload: string }>(
    `select payload from kv_cache where key = ?`,
    [scopedKey]
  );
  if (row) {
    try {
      const parsed = JSON.parse(row.payload);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultCategoriesFor(kind);
    } catch {
      return defaultCategoriesFor(kind);
    }
  }

  // Fallback and one-time migration from legacy unscoped key.
  const legacyKey = `categories_v2:${kind}`;
  const legacyRow = await db.getFirstAsync<{ payload: string }>(
    `select payload from kv_cache where key = ?`,
    [legacyKey]
  );
  if (!legacyRow) return defaultCategoriesFor(kind);
  try {
    const parsed = JSON.parse(legacyRow.payload);
    if (Array.isArray(parsed) && parsed.length > 0) {
      await saveCategories(kind, parsed, userId);
      await db.runAsync(`delete from kv_cache where key = ?`, [legacyKey]);
      return parsed;
    }
  } catch {
    // Ignore malformed legacy payload.
  }
  return defaultCategoriesFor(kind);
}

export async function saveCategories(kind: 'expense' | 'income', items: CategoryItem[], userId?: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `insert into kv_cache(key, payload, updated_at) values (?, ?, ?)
     on conflict(key) do update set payload = excluded.payload, updated_at = excluded.updated_at`,
    [categoriesKey(kind, userId), JSON.stringify(items), new Date().toISOString()]
  );
}

export async function addCustomCategory(
  kind: 'expense' | 'income',
  name: string,
  isSubscription = false,
  userId?: string
): Promise<string[]> {
  const trimmed = name.trim();
  const items = await getCategories(kind, userId);
  if (!trimmed) return items.filter((c) => !c.archived).map((c) => c.name);
  const idx = items.findIndex((i) => i.name.toLowerCase() === trimmed.toLowerCase());
  let next: CategoryItem[];
  if (idx >= 0) {
    next = items.map((item, i) =>
      i === idx ? { ...item, archived: false, ...(kind === 'expense' && isSubscription ? { isSubscription: true } : {}) } : item
    );
  } else {
    next = [
      ...items,
      { name: trimmed, archived: false, isDefault: false, ...(kind === 'expense' && isSubscription ? { isSubscription: true } : {}) },
    ];
  }
  await saveCategories(kind, next, userId);
  return next.filter((c) => !c.archived).map((c) => c.name);
}

export async function ensureSubscriptionCategory(name: string, userId?: string): Promise<void> {
  await addCustomCategory('expense', name, true, userId);
}

export async function syncCategoriesWithServer(
  userId: string,
  fetchRemote: () => Promise<{ expense: CategoryItem[]; income: CategoryItem[] }>,
  pushRemote: (kind: 'expense' | 'income', items: CategoryItem[]) => Promise<unknown>
): Promise<void> {
  try {
    const remote = await fetchRemote();
    const kinds: ('expense' | 'income')[] = ['expense', 'income'];
    for (const kind of kinds) {
      const remoteList = remote[kind];
      if (Array.isArray(remoteList) && remoteList.length > 0) {
        await saveCategories(kind, remoteList, userId);
      } else {
        const localList = await getCategories(kind, userId);
        if (localList.length > 0) {
          await pushRemote(kind, localList);
        }
      }
    }
  } catch {
    // Offline or backend not yet deployed; keep local cache intact.
  }
}

export interface CategoryBudget {
  category: string;
  limitPesewas: number;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetPesewas: number;
  savedPesewas: number;
}

function budgetsKey(userId?: string): string {
  return `budgets_v1:${userId ?? 'anon'}`;
}

export async function getBudgets(userId?: string): Promise<CategoryBudget[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload: string }>(
    `select payload from kv_cache where key = ?`,
    [budgetsKey(userId)]
  );
  if (!row) return [];
  try {
    const parsed = JSON.parse(row.payload);
    return Array.isArray(parsed) ? (parsed as CategoryBudget[]) : [];
  } catch {
    return [];
  }
}

export async function saveBudgets(items: CategoryBudget[], userId?: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `insert into kv_cache(key, payload, updated_at) values (?, ?, ?)
     on conflict(key) do update set payload = excluded.payload, updated_at = excluded.updated_at`,
    [budgetsKey(userId), JSON.stringify(items), new Date().toISOString()]
  );
}

function goalsKey(userId?: string): string {
  return `goals_v1:${userId ?? 'anon'}`;
}

export async function getGoals(userId?: string): Promise<SavingsGoal[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload: string }>(
    `select payload from kv_cache where key = ?`,
    [goalsKey(userId)]
  );
  if (!row) return [];
  try {
    const parsed = JSON.parse(row.payload);
    return Array.isArray(parsed) ? (parsed as SavingsGoal[]) : [];
  } catch {
    return [];
  }
}

export async function saveGoals(items: SavingsGoal[], userId?: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `insert into kv_cache(key, payload, updated_at) values (?, ?, ?)
     on conflict(key) do update set payload = excluded.payload, updated_at = excluded.updated_at`,
    [goalsKey(userId), JSON.stringify(items), new Date().toISOString()]
  );
}

export type OnboardingCheckpoint = 'wizard' | 'categories' | 'more';

function onboardingCheckpointKey(userId?: string): string {
  return `onboarding_checkpoint_v1:${userId ?? 'anon'}`;
}

export async function getOnboardingCheckpoint(userId?: string): Promise<OnboardingCheckpoint | null> {
  if (!userId) return null;
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload: string }>(
    `select payload from kv_cache where key = ?`,
    [onboardingCheckpointKey(userId)]
  );
  if (!row) return null;
  if (row.payload === 'wizard' || row.payload === 'categories' || row.payload === 'more') {
    return row.payload;
  }
  return null;
}

export async function saveOnboardingCheckpoint(
  step: OnboardingCheckpoint | null,
  userId?: string
): Promise<void> {
  if (!userId) return;
  const db = await getDb();
  const key = onboardingCheckpointKey(userId);
  if (step === null) {
    await db.runAsync(`delete from kv_cache where key = ?`, [key]);
    return;
  }
  await db.runAsync(
    `insert into kv_cache(key, payload, updated_at) values (?, ?, ?)
     on conflict(key) do update set payload = excluded.payload, updated_at = excluded.updated_at`,
    [key, step, new Date().toISOString()]
  );
}
