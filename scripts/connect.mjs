// Connects the commands in this folder to the shared database.
import fs from "node:fs";
import pg from "pg";

export async function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is empty. Fill it in in .env.local.");
  const address = new URL(url);
  address.searchParams.delete("sslmode");
  const certificate = process.env.DATABASE_CA_CERT || "certs/prod-ca-2021.crt";
  const local = ["localhost", "127.0.0.1"].includes(address.hostname);
  const client = new pg.Client({ connectionString: address.toString(), ssl: local ? false : { ca: fs.readFileSync(certificate, "utf8") } });
  await client.connect();
  return { client, host: address.hostname };
}

/** Runs a command, and turns a problem into one readable line. */
export async function run(command) {
  const { client } = await connect();
  try {
    console.log(await command(client));
  } catch (e) {
    console.error(e.code === "42P01" ? "The tables don't exist yet. Start the app once, then try again." : e.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}
