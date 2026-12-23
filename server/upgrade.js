// Idempotent, additive indexes for databases created by earlier releases.
// Documents use optional fields so existing rows and agreements stay intact.
import { readFileSync } from "node:fs";
import { connectPostgres } from "./postgres.js";
if (process.env.SUPABASE_DB_URL) {
  const pool = connectPostgres(process.env.SUPABASE_DB_URL);
  try {
    await pool.query(
      readFileSync(new URL("./upgrade.sql", import.meta.url), "utf8"),
    );
    console.log("PostgreSQL indexes ready");
  } finally {
    await pool.end();
  }
} else {
  const { db } = await import("./models.js");
  await db.close();
  console.log("SQLite schema ready");
}
