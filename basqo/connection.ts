import { Pool } from "pg";
export const env = process.env,
  local = env.NODE_ENV !== "production" && !!env.LOCAL_DB;
export function connect(migrate = false) {
  const connectionString = local
    ? env.LOCAL_DB
    : migrate
      ? env.MIGRATION_DB_URL
      : env.SUPABASE_DB_URL;
  if (
    !connectionString ||
    (!local &&
      (new URL(connectionString).search ||
        !["", "5432"].includes(new URL(connectionString).port)))
  )
    throw Error("Use a dedicated PostgreSQL URI, port 5432, no query options");
  return new Pool({
    connectionString,
    ssl: local
      ? false
      : { rejectUnauthorized: true, ca: env.DB_CA?.replaceAll("\\n", "\n") },
    options: "-c search_path=basqo -c statement_timeout=10000",
  });
}
