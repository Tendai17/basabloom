import { DatabaseSync, backup } from "node:sqlite";

import { resolve } from "node:path";
import { openSync, closeSync } from "node:fs";

if (!process.argv[2]) throw Error("Supply a new backup path");
if (process.env.SUPABASE_DB_URL)
  throw Error("Use PostgreSQL backups when connected to Supabase");
const db = new DatabaseSync(
  resolve(process.env.DATA_DIR || ".data", "bloom.sqlite"),
  { readOnly: true },
);
const file = resolve(process.argv[2]);
closeSync(openSync(file, "wx", 0o600));
try {
  await backup(db, file);
  console.log("Snapshot saved. Store it privately away from this server.");
} finally {
  db.close();
}
