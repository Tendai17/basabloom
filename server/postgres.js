import pg from "pg";
import { readFileSync } from "node:fs";

export function connectPostgres(uri) {
  let options;
  try {
    const url = new URL(uri);
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !url.password ||
      !url.username ||
      !url.hostname ||
      !url.pathname.slice(1) ||
      url.hash
    )
      throw Error();
    const local =
      url.hostname === "127.0.0.1" && process.env.NODE_ENV !== "production";
    options = {
      host: url.hostname,
      port: Number(url.port || 5432),
      database: decodeURIComponent(url.pathname.slice(1)),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      ssl: local
        ? false
        : {
            rejectUnauthorized: true,
            ...(process.env.SUPABASE_CA_FILE
              ? { ca: readFileSync(process.env.SUPABASE_CA_FILE, "utf8") }
              : {}),
          },
      max: 5,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      application_name: "basabloom",
    };
  } catch {
    throw Error("Check SUPABASE_DB_URL and the optional CA certificate path");
  }
  const pool = new pg.Pool(options);
  pool.on("error", (error) =>
    console.error("PostgreSQL connection lost", error.code),
  );
  return pool;
}
