/** Read-only reconciliation for a restored legacy snapshot. Never prints records. */
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "pg";
import { z } from "zod";
import { pathToFileURL } from "node:url";
const tables = [
  "users",
  "listings",
  "orders",
  "messages",
  "reports",
  "notices",
  "audit",
  "files",
  "sessions",
] as const;
type Table = (typeof tables)[number];
type Row = Record<string, unknown>;
export function inspect(data: Record<Table, Row[]>) {
  const digest = (v: string | Uint8Array) =>
    createHash("sha256").update(v).digest("hex");
  const ids = new Map<string, string>(),
    quarantine = new Set<string>(),
    emails = new Set<string>();
  const identity = (k: string) =>
    digest("basabloom/" + k)
      .slice(0, 32)
      .replace(/(.{8})(.{4}).(.{3}).(.{3})(.{12})/, "$1-$2-5$3-8$4-$5");
  const counts: Record<string, number> = {};
  let bcrypt = 0,
    checksummed = 0,
    payments = 0,
    withTerms = 0,
    dated = 0;
  for (const table of tables) {
    counts[table] = data[table].length;
    if (table === "sessions") continue;
    for (const r of data[table]) {
      const k = table + "/" + r.id;
      if (!r.id || ids.has(k)) quarantine.add(k);
      ids.set(k, identity(k));
    }
  }
  for (const table of tables)
    for (const r of data[table]) {
      const k = table + "/" + r.id,
        check = (type: Table, id: unknown) => {
          if (!id || !ids.has(type + "/" + id)) quarantine.add(k);
        };
      if (table === "sessions") {
        check("users", r.user);
        continue;
      }
      if (table === "files") {
        check("users", r.owner);
        if (r.privateOrder) check("orders", r.privateOrder);
        if (r.data instanceof Uint8Array && r.data.byteLength && digest(r.data))
          checksummed++;
        else quarantine.add(k);
        continue;
      }
      try {
        const doc = z
          .record(z.string(), z.unknown())
          .parse(typeof r.doc === "string" ? JSON.parse(r.doc) : r.doc);
        if (doc._id !== r.id) quarantine.add(k);
        if (
          doc.createdAt &&
          Number.isFinite(new Date(String(doc.createdAt)).valueOf())
        )
          dated++;
        if (table === "users") {
          const email = String(doc.email || "")
            .trim()
            .toLowerCase();
          if (!email || emails.has(email)) quarantine.add(k);
          emails.add(email);
          if (/^\$2[aby]\$/.test(String(doc.password || doc.hash))) bcrypt++;
          else quarantine.add(k);
        }
        if (table === "orders") {
          check("users", doc.buyerID);
          check("users", doc.sellerID);
          if (doc.gigID) check("listings", doc.gigID);
          if (doc.payment || doc.receipt || doc.paymentStatus) payments++;
          if (doc.terms || doc.snapshot || doc.package) withTerms++;
        }
        if (doc.userID) check("users", doc.userID);
        if (doc.sellerID) check("users", doc.sellerID);
        if (doc.to) check("users", doc.to);
      } catch {
        quarantine.add(k);
      }
    }
  return {
    counts,
    mapped: ids.size,
    bcrypt,
    checksummed,
    payments,
    withTerms,
    dated,
    conflicts: quarantine.size,
    operatorReviewRequired: true,
  };
}
async function main() {
  const file = process.argv[2],
    url = process.env.LEGACY_READONLY_URL;
  if (!!file === !!url)
    throw Error(
      "Choose one restored SQLite file or a read-only legacy database URI",
    );
  const data = {} as Record<Table, Row[]>;
  if (file) {
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      db.exec("begin");
      for (const t of tables) data[t] = db.prepare("select * from " + t).all();
    } finally {
      db.close();
    }
  } else {
    if (!url || new URL(url).search)
      throw Error("Use a PostgreSQL URI without query parameters");
    const pool = new Pool({
      connectionString: url,
      ssl: {
        rejectUnauthorized: true,
        ca: process.env.DB_CA?.replaceAll("\\n", "\n"),
      },
    });
    const c = await pool.connect();
    try {
      await c.query("begin isolation level repeatable read read only");
      for (const t of tables)
        data[t] = (await c.query("select * from basabloom." + t)).rows;
    } finally {
      await c.query("rollback");
      c.release();
      await pool.end();
    }
  }
  console.log(JSON.stringify(inspect(data)));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    console.error(
      "Snapshot inspection failed. Verify schema and read-only access.",
    );
    process.exitCode = 1;
  });
