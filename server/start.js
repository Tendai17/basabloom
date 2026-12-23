import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { connectPostgres } from "./postgres.js";
import { migrate } from "./migrate.js";

// The dashboard supplies a template. Never accept a password destination
// outside the expected Supabase pooler domain, or print the input on error.
export function renderSettings(env) {
  const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(
    env.SUPABASE_PROJECT_URL,
  )?.[1];
  if (!ref) throw Error("Check SUPABASE_PROJECT_URL in Render.");
  const value = env.SUPABASE_SESSION_POOLER?.trim() || "";
  const pool =
    /^postgres(?:ql)?:\/\/postgres\.([a-z0-9]{20})(?::[^@\s]*)?@([a-z0-9-]+\.pooler\.supabase\.com):5432\/postgres(?:\?[^#\s]*)?$/i.exec(
      value,
    );
  if (!pool || pool[1] !== ref)
    throw Error(
      "Copy the entire Session pooler URI for this project from Supabase Connect. Use port 5432 and leave the password placeholder in place.",
    );
  const password = env.SUPABASE_DB_PASSWORD;
  if (!password || password === "[YOUR-PASSWORD]")
    throw Error(
      "Enter the database password separately in SUPABASE_DB_PASSWORD.",
    );
  const origin = env.ORIGIN || env.RENDER_EXTERNAL_URL;
  if (
    !/^https:\/\/[a-z0-9.-]+\/?$/i.test(origin) ||
    !env.JWT_SECRET ||
    env.JWT_SECRET.length < 32
  )
    throw Error("Check the Render public URL and generated JWT_SECRET.");
  return {
    ORIGIN: origin.replace(/\/$/, ""),
    SUPABASE_DB_URL:
      "postgresql://postgres." +
      ref +
      ":" +
      encodeURIComponent(password) +
      "@" +
      pool[2] +
      ":5432/postgres",
  };
}

// Only the opt-in Render deployment initializes a fresh PostgreSQL schema.
// An existing installation is never overwritten or re-imported.
export async function prepareDatabase(pool) {
  const existing = await pool.query(
    "SELECT to_regnamespace('basabloom') IS NOT NULL AS present",
  );
  if (!existing.rows[0].present) {
    try {
      await migrate(pool, null, { commit: true });
      return "created";
    } catch (error) {
      if (error.code !== "42P06" && error.code !== "23505") throw error;
    }
  }
  // Check compatibility before applying additive indexes.
  for (const table of [
    "users",
    "listings",
    "orders",
    "messages",
    "notices",
    "reports",
    "audit",
  ])
    await pool.query(
      "SELECT id,doc,rowid FROM basabloom." + table + " LIMIT 0",
    );
  for (const table of ["sessions", "tokens", "devices", "files"])
    await pool.query("SELECT 1 FROM basabloom." + table + " LIMIT 0");
  await pool.query(
    readFileSync(new URL("./upgrade.sql", import.meta.url), "utf8"),
  );
  return "ready";
}

async function boot() {
  const env = process.env;
  if (env.BASABLOOM_MANAGED_SETUP === "1") {
    Object.assign(env, renderSettings(env));
    delete env.SUPABASE_DB_PASSWORD;
    delete env.SUPABASE_SESSION_POOLER;
    const pool = connectPostgres(env.SUPABASE_DB_URL);
    try {
      const status = await prepareDatabase(pool);
      console.log("BasaBloom PostgreSQL schema", status);
    } catch (error) {
      const reason =
        error.code === "28P01"
          ? "Check the database password."
          : error.code === "42501"
            ? "Database account needs permission to create the private schema and indexes."
            : "Check that the project is running and the Session pooler connection is correct.";
      throw Error("Supabase setup failed. " + reason);
    } finally {
      await pool.end();
    }
  }
  await import("./index.js");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  boot().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
