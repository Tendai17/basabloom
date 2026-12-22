import { backup } from "node:sqlite";
import { db } from "./models.js";
import { resolve } from "node:path";
import { openSync, closeSync } from "node:fs";

if (!process.argv[2]) throw Error("Supply a new backup path");
const file = resolve(process.argv[2]);
closeSync(openSync(file, "wx", 0o600));
try {
  await backup(db, file);
  console.log("Snapshot saved. Store it privately away from this server.");
} finally {
  db.close();
}
