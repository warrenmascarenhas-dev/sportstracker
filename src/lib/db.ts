import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { schema } from "./schema";
import { seed } from "@/server/seed";

export interface Queryable {
  query<T>(sql: string, params?: any[]): Promise<{ rows: T[] }>;
}
export interface Db extends Queryable {
  exec(sql: string): Promise<unknown>;
  transaction(fn: (tx: Queryable) => Promise<unknown>): Promise<unknown>;
}

const store = globalThis as unknown as { __db?: Promise<Db> };

export function getDb(): Promise<Db> {
  store.__db ??= open().catch((err) => {
    store.__db = undefined;
    throw err;
  });
  return store.__db;
}

// DATABASE_URL means Supabase. Without it, a database inside the app is used.
// DATA_DIR=memory (the tests) always wins, so tests can never touch the shared database.
async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  return url && process.env.DATA_DIR !== "memory" ? openServer(url) : openLocal();
}

async function openLocal(): Promise<Db> {
  const dir = process.env.DATA_DIR ?? path.join(process.cwd(), ".data", "db");
  const memory = dir === "memory";
  if (!memory) fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(memory ? undefined : dir);
  await db.exec(schema);
  if (!memory) await seed(db);
  return db;
}

/**
 * Supabase's session pooler (port 5432) allows 15 connections in total, which a few copies of the app on Vercel
 * use up. Its transaction pooler (port 6543) has the same address and shares them between many more.
 * Each query or transaction may then run on a different connection, so never rely on anything that outlives one:
 * `set`, `listen`, temporary tables, session locks or named prepared statements.
 */
export function serverAddress(url: string): URL {
  const address = new URL(url);
  // pg lets settings in the address override the ones in openServer, so drop them.
  address.searchParams.delete("sslmode");
  if (address.hostname.endsWith(".pooler.supabase.com") && ["", "5432"].includes(address.port)) address.port = "6543";
  return address;
}

/** The shared database. Sample data is never added to it. */
async function openServer(url: string): Promise<Db> {
  const address = serverAddress(url);
  const local = ["localhost", "127.0.0.1"].includes(address.hostname);
  const certificate = process.env.DATABASE_CA_CERT ?? path.join(process.cwd(), "certs", "prod-ca-2021.crt");
  if (!local && !fs.existsSync(certificate))
    throw new Error(`Database certificate not found at ${certificate}. Download it from Supabase (Database Settings, SSL Configuration).`);
  const pool = new pg.Pool({
    connectionString: address.toString(),
    ssl: local ? false : { ca: fs.readFileSync(certificate, "utf8") },
    max: Number(process.env.DATABASE_POOL_SIZE ?? 5),
  });
  pool.on("error", (err) => console.error("Database connection lost", err));

  const db: Db = {
    query: (sql, params) => pool.query(sql, params) as any,
    exec: (sql) => pool.query(sql),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await fn({ query: (sql, params) => client.query(sql, params) as any });
        await client.query("commit");
        client.release();
        return result;
      } catch (err) {
        // Close the connection rather than reuse one in an unknown state. This also rolls back.
        client.release(true);
        throw err;
      }
    },
  };
  // One start at a time may change the schema. Statements sent together run as one transaction.
  try {
    await db.exec(`select pg_advisory_xact_lock(727274);\n${schema}`);
  } catch (err) {
    await pool.end();
    throw err;
  }
  return db;
}

export async function q<T = Record<string, any>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  return (await db.query<T>(sql, params as any[])).rows;
}

export async function one<T = Record<string, any>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await q<T>(sql, params))[0];
}

/** Saves everything in `fn` or nothing. Use `tx` for every query inside, and don't call redirect there: it works by throwing. */
export async function inTransaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
  let result!: T;
  await (await getDb()).transaction(async (tx) => { result = await fn(tx); });
  return result;
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
