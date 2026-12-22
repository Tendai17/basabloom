import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

export const directory = process.env.DATA_DIR || ".data";
mkdirSync(directory, { recursive: true, mode: 0o700 });
export const db = new DatabaseSync(join(directory, "bloom.sqlite"));
db.exec(`
PRAGMA busy_timeout=5000;
PRAGMA journal_mode=WAL;
PRAGMA synchronous=FULL;
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, owner TEXT NOT NULL, privateOrder TEXT, mime TEXT NOT NULL, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(sid TEXT PRIMARY KEY, user TEXT NOT NULL, end INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
CREATE TABLE IF NOT EXISTS tokens(user TEXT, type TEXT, digest TEXT UNIQUE, expires INTEGER, PRIMARY KEY(user,type));
CREATE TABLE IF NOT EXISTS devices(endpoint TEXT PRIMARY KEY, user TEXT NOT NULL, keys TEXT NOT NULL);
`);

export const newId = () => randomBytes(12).toString("hex");
export function transaction(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// Nested package, portfolio and order history data stays with its owning record.
// Callers use fixed SQL predicates with bound parameters.
function records(table) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS ${table}(id TEXT PRIMARY KEY, doc TEXT NOT NULL CHECK(json_valid(doc)))`,
  );
  const get = db.prepare(`SELECT doc FROM ${table} WHERE id=?`);
  const insert = db.prepare(`INSERT INTO ${table} VALUES(?,?)`);
  const update = db.prepare(`UPDATE ${table} SET doc=? WHERE id=?`);
  return {
    get(id) {
      const row = get.get(id);
      return row && JSON.parse(row.doc);
    },
    list(where = "1", ...args) {
      return db
        .prepare(`SELECT doc FROM ${table} WHERE ${where}`)
        .all(...args)
        .map((row) => JSON.parse(row.doc));
    },
    create(data) {
      const now = new Date().toISOString();
      const doc = { ...data, _id: newId(), createdAt: now, updatedAt: now };
      insert.run(doc._id, JSON.stringify(doc));
      return doc;
    },
    save(doc) {
      doc.updatedAt = new Date().toISOString();
      if (!update.run(JSON.stringify(doc), doc._id).changes)
        throw Error("Unknown record");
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
db.exec(`
CREATE UNIQUE INDEX IF NOT EXISTS email ON users(doc->>'email');
CREATE UNIQUE INDEX IF NOT EXISTS receipt ON orders(doc->>'receipt');
CREATE INDEX IF NOT EXISTS buyer ON orders(doc->>'buyerID');
CREATE INDEX IF NOT EXISTS seller ON orders(doc->>'sellerID');
CREATE INDEX IF NOT EXISTS brief ON orders(doc->>'gigID');
CREATE INDEX IF NOT EXISTS inbox ON notices(doc->>'user',doc->>'createdAt');
CREATE INDEX IF NOT EXISTS sender ON messages(doc->>'userID');
CREATE INDEX IF NOT EXISTS recipient ON messages(doc->>'to');
`);
export function expire() {
  db.prepare("DELETE FROM sessions WHERE end<=?").run(Date.now());
  db.prepare("DELETE FROM tokens WHERE expires<=?").run(Date.now());
}
