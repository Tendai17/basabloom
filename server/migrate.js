import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { connectPostgres } from "./postgres.js";

const tables = {
  users: ["id", "doc"],
  listings: ["id", "doc"],
  orders: ["id", "doc"],
  messages: ["id", "doc"],
  notices: ["id", "doc"],
  reports: ["id", "doc"],
  audit: ["id", "doc"],
  files: ["id", "owner", "privateOrder", "mime", "data"],
  devices: ["endpoint", "user", "keys"],
  sessions: ["sid", "user", "end"],
  tokens: ["user", "type", "digest", "expires"],
};

// The source is a consistent read-only snapshot. The schema, copy and validation
// all share one PostgreSQL transaction. Never merge into an existing schema.
export async function migrate(pool, sourcePath, { commit = false } = {}) {
  const source = sourcePath
    ? new DatabaseSync(sourcePath, { readOnly: true })
    : null;
  let client;
  const counts = {};
  try {
    source?.exec("BEGIN");
    if (
      source &&
      source.prepare("PRAGMA integrity_check").get().integrity_check !== "ok"
    )
      throw Error("SQLite integrity check failed");
    client = await pool.connect();
    await client.query("BEGIN");
    await client.query(
      readFileSync(new URL("./postgres.sql", import.meta.url), "utf8"),
    );
    await client.query(
      readFileSync(new URL("./upgrade.sql", import.meta.url), "utf8"),
    );
    for (const [name, columns] of Object.entries(tables)) {
      const table = "basabloom." + name;
      const names = columns.map((c) => '"' + c + '"').join(",");
      const params = columns.map((_, i) => "$" + (i + 1)).join(",");
      const insert = `INSERT INTO ${table} (${names}) VALUES (${params}) RETURNING ${names}`;
      let count = 0;
      if (source) {
        for (const row of source
          .prepare(`SELECT * FROM ${name} ORDER BY rowid`)
          .iterate()) {
          const values = columns.map((c) =>
            c === "data" ? Buffer.from(row.data) : row[c],
          );
          const {
            rows: [saved],
          } = await client.query(insert, values);
          for (const key of columns) {
            const before =
              key === "doc"
                ? JSON.parse(row.doc)
                : key === "data"
                  ? Buffer.from(row.data)
                  : row[key];
            const after = ["expires", "end"].includes(key)
              ? Number(saved[key])
              : saved[key];
            if (!isDeepStrictEqual(before, after))
              throw Error("Verification failed for " + name + "." + key);
          }
          count++;
        }
      }
      const {
        rows: [total],
      } = await client.query("SELECT count(*) FROM " + table);
      if (Number(total.count) !== count)
        throw Error("Row count mismatch for " + name);
      counts[name] = count;
    }
    await client.query(commit ? "COMMIT" : "ROLLBACK");
    return counts;
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client?.release();
    source?.close();
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const args = process.argv.slice(2);
  if (
    !process.env.SUPABASE_DB_URL ||
    args.some((a) => !["--commit", "--empty"].includes(a))
  )
    throw Error(
      "Set SUPABASE_DB_URL. Supported options are --empty and --commit.",
    );
  const pool = connectPostgres(process.env.SUPABASE_DB_URL);
  try {
    const commit = args.includes("--commit");
    const source = args.includes("--empty")
      ? null
      : resolve(process.env.DATA_DIR || ".data", "bloom.sqlite");
    const counts = await migrate(pool, source, { commit });
    console.log("Verified records", counts);
    console.log(
      commit
        ? "Committed basabloom schema."
        : "Dry run rolled back. Use --commit to persist.",
    );
  } catch (error) {
    console.error(
      "Migration failed",
      error.code || error.name,
      error.code === "42P06"
        ? "The basabloom schema already exists. No overwrite attempted."
        : "Check connectivity, certificate, database permissions and source integrity.",
    );
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
