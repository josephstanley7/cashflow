import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';

let database: Promise<SQLite.SQLiteDatabase> | undefined;
const inflight = new Map<string, Promise<string>>();

function getDatabase() {
  database ??= (async () => {
    const db = await SQLite.openDatabaseAsync('financial-retries.db');
    await db.execAsync('create table if not exists retries (fingerprint text primary key, request_id text not null)');
    return db;
  })().catch((error: unknown) => { database = undefined; throw error; });
  return database;
}

export async function prepareFinancialRequest(path: string, body: Record<string, unknown>, token: string) {
  const { requestId: proposed, ...payload } = body;
  const fingerprint = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify([token, path, payload])
  );
  let pending = inflight.get(fingerprint);
  if (!pending) {
    pending = (async () => {
      const db = await getDatabase();
      await db.runAsync('insert or ignore into retries(fingerprint, request_id) values (?, ?)', fingerprint, String(proposed));
      const row = await db.getFirstAsync<{ request_id: string }>('select request_id from retries where fingerprint = ?', fingerprint);
      if (!row) throw new Error('Could not prepare financial request');
      return row.request_id;
    })();
    inflight.set(fingerprint, pending);
    void pending.finally(() => inflight.delete(fingerprint)).catch(() => {});
  }
  const requestId = await pending;
  return {
    body: JSON.stringify({ ...payload, requestId }),
    finish: async () => {
      const db = await getDatabase();
      await db.runAsync('delete from retries where fingerprint = ? and request_id = ?', fingerprint, requestId);
    },
  };
}
