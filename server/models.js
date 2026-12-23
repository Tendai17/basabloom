import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { connectPostgres } from "./postgres.js";

export const directory = process.env.DATA_DIR || ".data";
export const postgres = Boolean(process.env.SUPABASE_DB_URL);
const pool = postgres ? connectPostgres(process.env.SUPABASE_DB_URL) : null;
let sqlite;
if (!postgres || !process.env.JWT_SECRET)
  mkdirSync(directory, { recursive: true, mode: 0o700 });
if (!postgres) {
  sqlite = new DatabaseSync(join(directory, "bloom.sqlite"));
  sqlite.exec(readFileSync(new URL("./sqlite.sql", import.meta.url), "utf8"));
}
export const newId = () => randomBytes(12).toString("hex");
const context = new AsyncLocalStorage();
const effects = new AsyncLocalStorage();
export function afterCommit(fn) {
  const queue = effects.getStore();
  if (queue) queue.push(fn);
  else fn();
}
// SQLite has a single connection. Keep other callers out of an async transaction.
let tail = Promise.resolve();
function exclusive(fn) {
  const result = tail.then(fn);
  tail = result.catch(() => {});
  return result;
}
async function execute(method, sql, args) {
  const current = context.getStore();
  if (sqlite) {
    const run = () =>
      sqlite.prepare(sql.replaceAll("basabloom.", ""))[method](...args);
    return current ? run() : exclusive(run);
  }
  // All SQL is static, with ? used only as a parameter marker.
  let index = 0;
  const result = await (current || pool).query(
    sql.replaceAll("?", () => "$" + ++index),
    args,
  );
  if (method === "run") return { changes: result.rowCount };
  return method === "get" ? result.rows[0] : result.rows;
}
export const db = {
  get: (sql, ...args) => execute("get", sql, args),
  all: (sql, ...args) => execute("all", sql, args),
  run: (sql, ...args) => execute("run", sql, args),
  close: () => (pool ? pool.end() : exclusive(() => sqlite.close())),
};
export async function transaction(fn) {
  if (context.getStore()) throw Error("Nested transaction");
  async function perform() {
    const client = pool ? await pool.connect() : sqlite;
    const command = (sql) => (pool ? client.query(sql) : sqlite.exec(sql));
    try {
      await command(pool ? "BEGIN" : "BEGIN IMMEDIATE");
      const tasks = [];
      const result = await effects.run(tasks, () => context.run(client, fn));
      await command("COMMIT");
      for (const fn of tasks)
        queueMicrotask(() => {
          try {
            fn();
          } catch {
            console.error("Event dispatch failed");
          }
        });
      return result;
    } catch (error) {
      await command("ROLLBACK");
      throw error;
    } finally {
      if (pool) client.release();
    }
  }
  return pool ? perform() : exclusive(perform);
}

function decode({ doc }) {
  return postgres ? doc : JSON.parse(doc);
}
// Only application constants supply table names and WHERE fragments.
function records(name) {
  const table = "basabloom." + name;
  return {
    async get(id, lock = false) {
      if (lock && !context.getStore())
        throw Error("Row lock requires transaction");
      const row = await db.get(
        `SELECT doc FROM ${table} WHERE id=?` +
          (lock && pool ? " FOR UPDATE" : ""),
        id,
      );
      return row && decode(row);
    },
    async list(where = "TRUE", ...args) {
      return (
        await db.all(`SELECT doc FROM ${table} WHERE ${where}`, ...args)
      ).map(decode);
    },
    async create(data, unique = false) {
      const now = new Date().toISOString();
      const doc = { ...data, _id: newId(), createdAt: now, updatedAt: now };
      const result = await db.run(
        `INSERT INTO ${table}(id,doc) VALUES(?,?)` +
          (unique ? " ON CONFLICT DO NOTHING" : ""),
        doc._id,
        JSON.stringify(doc),
      );
      return result.changes ? doc : null;
    },
    async save(doc) {
      const previous = doc.updatedAt;
      const updatedAt = new Date(
        Math.max(Date.now(), Date.parse(previous) + 1),
      ).toISOString();
      const result = await db.run(
        `UPDATE ${table} SET doc=? WHERE id=? AND doc->>'updatedAt'=?`,
        JSON.stringify({ ...doc, updatedAt }),
        doc._id,
        previous,
      );
      if (!result.changes)
        throw Object.assign(Error("Record changed. Refresh and try again."), {
          status: 409,
        });
      doc.updatedAt = updatedAt;
    },
  };
}
export const User = records("users"),
  Listing = records("listings"),
  Order = records("orders"),
  Message = records("messages"),
  Notice = records("notices"),
  Report = records("reports"),
  Audit = records("audit");
export async function expire() {
  await db.run('DELETE FROM basabloom.sessions WHERE "end"<=?', Date.now());
  await db.run("DELETE FROM basabloom.tokens WHERE expires<=?", Date.now());
}
