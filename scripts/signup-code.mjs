// Makes, lists and cancels sign-up codes for new owners, in the shared database.
import { cancelSignupCode, listSignupCodes, newSignupCode } from "./account-tools.mjs";
import { run } from "./connect.mjs";

const [first, id] = process.argv.slice(2);
if (!first) {
  console.error('Say who the code is for: npm run signup:code "Jamie, Rockets". Or use: list, cancel <id>.');
  process.exit(1);
}
await run(async (db) => {
  if (first === "list") {
    const codes = await listSignupCodes(db);
    return codes.map((c) => `${c.id}  ${c.state.padEnd(9)}  until ${c.expires_at.toISOString().slice(0, 10)}  ${c.note}`).join("\n") || "No codes yet.";
  }
  if (first === "cancel") return (await cancelSignupCode(db, id ?? "")) ? "Cancelled." : "No unused code has that id.";
  const note = process.argv.slice(2).join(" ");
  return `Sign-up code for ${note}: ${await newSignupCode(db, note)}\nIt works once, for 14 days. It won't be shown again.`;
});
