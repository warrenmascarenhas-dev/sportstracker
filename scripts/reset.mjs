// Deletes the local database. Sample data is recreated the next time the app starts.
// Stop the app first.
import fs from "node:fs";
fs.rmSync(new URL("../.data/db", import.meta.url), { recursive: true, force: true });
console.log("Local database removed. Start the app to recreate the sample data.");
