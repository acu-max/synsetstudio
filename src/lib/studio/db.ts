import type { Annotation } from "./core";

/** IndexedDB holds every annotation (no 5 MB cap like localStorage). One object per row, keyed by rowId. */
const DB_NAME = "synset-studio";
const STORE = "records";
const META = "meta";
let dbp: Promise<IDBDatabase> | undefined;

function req<T>(r: IDBRequest<T>) {
  return new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
function done(tx: IDBTransaction) {
  return new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error ?? new Error("IndexedDB write failed"));
    tx.onabort = () => rej(tx.error ?? new Error("IndexedDB write aborted"));
  });
}

export function openDb() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE);
        if (!r.result.objectStoreNames.contains(META)) r.result.createObjectStore(META);
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => { dbp = undefined; rej(r.error ?? new Error("Could not open IndexedDB")); };
      r.onblocked = () => rej(new Error("Storage is blocked by another open tab of the studio. Close other tabs and reload."));
    });
  }
  return dbp;
}

export async function readAll(): Promise<Record<number, Annotation>> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readonly");
  const os = tx.objectStore(STORE);
  const [keys, vals] = await Promise.all([req(os.getAllKeys()), req(os.getAll())]);
  const out: Record<number, Annotation> = {};
  keys.forEach((k, i) => { out[Number(k)] = vals[i] as Annotation; });
  return out;
}

/** Writes changed rows (undefined = delete). Optionally clears everything first. Resolves only after commit. */
export async function writeRows(rows: Map<number, Annotation | undefined>, clearFirst = false) {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite", { durability: "strict" } as IDBTransactionOptions);
  const os = tx.objectStore(STORE);
  if (clearFirst) os.clear();
  rows.forEach((v, k) => { if (v === undefined) os.delete(k); else os.put(v, k); });
  await done(tx);
}

export async function getMeta(key: string) {
  const db = await openDb();
  return req(db.transaction(META, "readonly").objectStore(META).get(key));
}
export async function setMeta(key: string, value: unknown) {
  const db = await openDb();
  const tx = db.transaction(META, "readwrite");
  tx.objectStore(META).put(value, key);
  await done(tx);
}
