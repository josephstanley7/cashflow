import * as SQLite from 'expo-sqlite';

export interface EstimatePreference {
  through: string | null;
  reservePesewas: number;
}

export const defaultEstimate: EstimatePreference = { through: null, reservePesewas: 0 };
let database: Promise<SQLite.SQLiteDatabase> | undefined;
function getDatabase() {
  database ??= (async () => {
    const db = await SQLite.openDatabaseAsync('estimate-preferences.db');
    await db.execAsync('create table if not exists preferences (user_id text primary key, value text not null)');
    return db;
  })().catch((error: unknown) => { database = undefined; throw error; });
  return database;
}

export async function loadEstimatePreference(userId: string): Promise<EstimatePreference> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>('select value from preferences where user_id = ?', userId);
  if (!row) return defaultEstimate;
  try {
    const value = JSON.parse(row.value) as EstimatePreference;
    if ((value.through === null || /^\d{4}-\d{2}-\d{2}$/.test(value.through)) &&
        Number.isSafeInteger(value.reservePesewas) && value.reservePesewas >= 0) return value;
  } catch {}
  return defaultEstimate;
}

export async function saveEstimatePreference(userId: string, value: EstimatePreference) {
  const db = await getDatabase();
  await db.runAsync('insert or replace into preferences(user_id, value) values (?, ?)', userId, JSON.stringify(value));
}
