// Checks the Supabase connection. Reads only; changes nothing.
import fs from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is empty. Fill it in in .env.local.");
const address = new URL(url);
address.searchParams.delete("sslmode");
const certificate = process.env.DATABASE_CA_CERT || "certs/prod-ca-2021.crt";
const local = ["localhost", "127.0.0.1"].includes(address.hostname);
const client = new pg.Client({ connectionString: address.toString(), ssl: local ? false : { ca: fs.readFileSync(certificate, "utf8") } });
await client.connect();
const { rows } = await client.query(
  "select count(*)::int as tables, count(*) filter (where not rowsecurity)::int as open from pg_tables where schemaname = 'public'");
console.log(`Connected to ${address.hostname}. Tables: ${rows[0].tables}. Without row level security: ${rows[0].open}.`);
await client.end();
