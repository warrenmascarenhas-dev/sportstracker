// Makes a one-time link to choose a password, in the shared database.
import { newPasswordLink } from "./account-tools.mjs";
import { run } from "./connect.mjs";

const email = process.argv[2];
if (!email) {
  console.error("Add the person's email: npm run password:link jamie@example.com");
  process.exit(1);
}
await run(async (db) => {
  const token = await newPasswordLink(db, email);
  if (!token) throw new Error("Nobody has an account with that address.");
  const site = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${site}/password/${token}\nIt works once, for 24 hours, and replaces any earlier link. Whoever has it gets the account, so send it only to that person.`;
});
