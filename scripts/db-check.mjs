// Checks the Supabase connection. Reads only; changes nothing.
import { connect } from "./connect.mjs";

const { client, host } = await connect();
const { rows } = await client.query(
  "select count(*)::int as tables, count(*) filter (where not rowsecurity)::int as open from pg_tables where schemaname = 'public'");
console.log(`Connected to ${host}. Tables: ${rows[0].tables}. Without row level security: ${rows[0].open}.`);
await client.end();
