import test from "node:test";
import assert from "node:assert/strict";
import { renderSettings, prepareDatabase } from "../server/start.js";
import { temporaryPostgres } from "./postgres.js";
import { connectPostgres } from "../server/postgres.js";

const env = {
  SUPABASE_PROJECT_URL: "https://abcdefghijklmnopqrst.supabase.co",
  SUPABASE_SESSION_POOLER:
    "postgresql://postgres.abcdefghijklmnopqrst:[YOUR-PASSWORD]@aws-1-eu-west-1.pooler.supabase.com:5432/postgres",
  SUPABASE_DB_PASSWORD: "test only @:/%?#",
  JWT_SECRET: "x".repeat(40),
  RENDER_EXTERNAL_URL: "https://example.onrender.com/",
};
test("Render uses the exact Supabase project, a private password and the provided HTTPS origin", () => {
  const result = renderSettings(env);
  const url = new URL(result.SUPABASE_DB_URL);
  assert.equal(decodeURIComponent(url.password), env.SUPABASE_DB_PASSWORD);
  assert.equal(url.hostname, "aws-1-eu-west-1.pooler.supabase.com");
  assert.equal(url.username, "postgres.abcdefghijklmnopqrst");
  assert.equal(result.ORIGIN, "https://example.onrender.com");
  for (const value of [
    env.SUPABASE_PROJECT_URL,
    "",
    env.SUPABASE_SESSION_POOLER.replace("5432", "6543"),
    env.SUPABASE_SESSION_POOLER.replace(
      "abcdefghijklmnopqrst",
      "zyxwvutsrqponmlkjihg",
    ),
    env.SUPABASE_SESSION_POOLER.replace("supabase.com", "example.org"),
  ]) {
    assert.throws(
      () => renderSettings({ ...env, SUPABASE_SESSION_POOLER: value }),
      /Session pooler/,
    );
  }
  assert.throws(
    () => renderSettings({ ...env, SUPABASE_DB_PASSWORD: "" }),
    /password/,
  );
});
test(
  "Managed startup creates the private schema once and preserves data on redeploy",
  { skip: !process.env.BLOOM_TEST_PG },
  async (t) => {
    const db = await temporaryPostgres(),
      pool = connectPostgres(db.uri);
    t.after(async () => {
      await pool.end();
      await db.close();
    });
    await pool.query(
      "CREATE TABLE public.keep_existing(id int); INSERT INTO public.keep_existing VALUES(1)",
    );
    assert.equal(await prepareDatabase(pool), "created");
    await pool.query("INSERT INTO basabloom.users(id,doc) VALUES($1,$2)", [
      "account",
      JSON.stringify({ _id: "account" }),
    ]);
    assert.equal(await prepareDatabase(pool), "ready");
    assert.equal(await prepareDatabase(pool), "ready");
    assert.equal(
      (await pool.query("SELECT id FROM basabloom.users")).rows[0].id,
      "account",
    );
    assert.equal(
      (await pool.query("SELECT id FROM public.keep_existing")).rows[0].id,
      1,
    );
  },
);
