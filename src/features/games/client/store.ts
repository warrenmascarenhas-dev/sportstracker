// The device's saved copy: unsent entries and the last game view.
import type { GameView, Op } from "../types";

export interface Queued { seq?: number; gameId: string; userId: string; op: Op; rejected?: string; held?: boolean }

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("tracker", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("queue", { keyPath: "seq", autoIncrement: true });
      req.result.createObjectStore("views");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let db: Promise<IDBDatabase> | undefined;
async function run<T>(store: "queue" | "views", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  db ??= open();
  const tx = (await db).transaction(store, mode);
  const req = fn(tx.objectStore(store));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const allQueued = async (gameId: string, userId: string) =>
  (await run<Queued[]>("queue", "readonly", (s) => s.getAll())).filter((i) => i.gameId === gameId && i.userId === userId);
export const enqueue = (item: Queued) => run<number>("queue", "readwrite", (s) => s.add(item));
export const updateQueued = (item: Queued) => run("queue", "readwrite", (s) => s.put(item));
export const removeQueued = (seq: number) => run("queue", "readwrite", (s) => s.delete(seq));
export const saveView = (key: string, view: GameView) => run("views", "readwrite", (s) => s.put(view, key));
export const readView = (key: string) => run<GameView | undefined>("views", "readonly", (s) => s.get(key));
