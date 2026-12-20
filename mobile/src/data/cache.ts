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
  await db.runAsync(`delete from kv_cache`);
}

export interface CategoryItem {
  name: string;
  archived: boolean;
  isDefault: boolean;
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

export async function getCategories(kind: 'expense' | 'income'): Promise<CategoryItem[]> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload: string }>(
    `select payload from kv_cache where key = ?`,
    [`categories_v2:${kind}`]
  );
  if (!row) return defaultCategoriesFor(kind);
  try {
    const parsed = JSON.parse(row.payload);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultCategoriesFor(kind);
  } catch {
    return defaultCategoriesFor(kind);
  }
}

export async function saveCategories(kind: 'expense' | 'income', items: CategoryItem[]): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `insert into kv_cache(key, payload, updated_at) values (?, ?, ?)
     on conflict(key) do update set payload = excluded.payload, updated_at = excluded.updated_at`,
    [`categories_v2:${kind}`, JSON.stringify(items), new Date().toISOString()]
  );
}
