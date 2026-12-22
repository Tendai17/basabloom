import { randomBytes } from "node:crypto";
import { connectPostgres } from "../server/postgres.js";
import { migrate } from "../server/migrate.js";

// Never use a deployed database for tests, even if its URI is inherited.
export async function temporaryPostgres() {
  const uri = process.env.BLOOM_TEST_PG;
  const local = new URL(uri);
  if (local.hostname !== "127.0.0.1" || local.pathname !== "/postgres")
    throw Error("Use a local PostgreSQL maintenance database");
  const admin = connectPostgres(uri);
  const name = "bloom_test_" + randomBytes(8).toString("hex");
  await admin.query("CREATE DATABASE " + name);
  local.pathname = "/" + name;
  return {
    uri: local.href,
    async close() {
      try {
        await admin.query("DROP DATABASE " + name);
      } finally {
        await admin.end();
      }
    },
  };
}

export async function prepareTestDatabase() {
  process.env.SUPABASE_DB_URL = "";
  if (!process.env.BLOOM_TEST_PG) return;
  const database = await temporaryPostgres();
  process.env.SUPABASE_DB_URL = database.uri;
  const pool = connectPostgres(database.uri);
  try {
    await migrate(pool, null, { commit: true });
  } finally {
    await pool.end();
  }
  return database;
}
