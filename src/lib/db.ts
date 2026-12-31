import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { schema } from "./schema";
import { seed } from "@/server/seed";

const store = globalThis as unknown as { __db?: Promise<PGlite> };

export function getDb(): Promise<PGlite> {
  store.__db ??= open().catch((err) => {
    store.__db = undefined;
    throw err;
  });
  return store.__db;
}

async function open() {
  const dir = process.env.DATA_DIR ?? path.join(process.cwd(), ".data", "db");
  const memory = dir === "memory";
  if (!memory) fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(memory ? undefined : dir);
  await db.exec(schema);
  if (!memory) await seed(db);
  return db;
}

export async function q<T = Record<string, any>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  return (await db.query<T>(sql, params as any[])).rows;
}

export async function one<T = Record<string, any>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await q<T>(sql, params))[0];
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
