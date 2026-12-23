import { provider, individual, finish } from "./roles.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { connectPostgres } from "../server/postgres.js";
import { temporaryPostgres } from "./postgres.js";
import { migrate } from "../server/migrate.js";

test(
  "SQLite to PostgreSQL copy, dry run, rollback and overwrite protection",
  { skip: !process.env.BLOOM_TEST_PG },
  async (t) => {
    const database = await temporaryPostgres();
    const pool = connectPostgres(database.uri);
    const dir = mkdtempSync(join(tmpdir(), "bloom-migration-"));
    const path = join(dir, "bloom.sqlite");
    const db = new DatabaseSync(path);
    t.after(async () => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
      await pool.end();
      await database.close();
    });
    db.exec(readFileSync("server/sqlite.sql", "utf8"));
    const tables = [
      "users",
      "listings",
      "orders",
      "messages",
      "notices",
      "reports",
      "audit",
    ];
    for (const table of tables) {
      for (const id of ["second", "first"]) {
        db.prepare(`INSERT INTO ${table} VALUES (?,?)`).run(
          id,
          JSON.stringify({
            _id: id,
            title: "Mutare · résumé",
            nested: [1, true, null],
            updatedAt: new Date().toISOString(),
          }),
        );
      }
    }
    const bytes = Buffer.from([0, 255, 100, 0, 123, 128]);
    db.prepare("INSERT INTO files VALUES(?,?,?,?,?)").run(
      "image",
      "provider",
      "private",
      "image/webp",
      bytes,
    );
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      "session",
      "first",
      Date.now(),
    );
    db.prepare("INSERT INTO tokens VALUES(?,?,?,?)").run(
      "first",
      "verify",
      "digest",
      Date.now(),
    );
    db.prepare("INSERT INTO devices VALUES(?,?,?)").run(
      "endpoint",
      "first",
      "{}",
    );
    const empty = async () =>
      assert.equal(
        (await pool.query("SELECT to_regnamespace('basabloom') AS schema"))
          .rows[0].schema,
        null,
      );
    const counts = await migrate(pool, path);
    assert.equal(Object.keys(counts).length, 11);
    assert.equal(counts.users, 2);
    await empty();
    db.prepare("INSERT INTO audit VALUES (?,?)").run(
      "wrong",
      '{"_id":"other"}',
    );
    await assert.rejects(migrate(pool, path, { commit: true }), {
      code: "23514",
    });
    await empty();
    db.prepare("DELETE FROM audit WHERE id=?").run("wrong");
    assert.deepEqual(await migrate(pool, path, { commit: true }), counts);
    await assert.rejects(migrate(pool, path, { commit: true }), {
      code: "42P06",
    });
    const [file] = (await pool.query("SELECT * FROM basabloom.files")).rows;
    assert.equal(file.privateOrder, "private");
    assert.deepEqual(file.data, bytes);
    assert.deepEqual(
      (
        await pool.query("SELECT id FROM basabloom.messages ORDER BY rowid")
      ).rows.map((r) => r.id),
      ["second", "first"],
    );
    assert.equal(db.prepare("SELECT count(*) AS n FROM users").get().n, 2);
  },
);

test(
  "migrated accounts keep sessions, passwords and published services",
  { skip: !process.env.BLOOM_TEST_PG },
  async (t) => {
    const { spawn } = await import("node:child_process");
    const { once } = await import("node:events");
    const dir = mkdtempSync(join(tmpdir(), "bloom-cutover-"));
    const database = await temporaryPostgres();
    let server,
      root,
      cookie = "";
    async function stop() {
      if (server?.exitCode === null && server.kill())
        await once(server, "exit");
    }
    t.after(async () => {
      await stop();
      await database.close();
      rmSync(dir, { recursive: true, force: true });
    });
    async function start(uri) {
      server = spawn(process.execPath, ["server/index.js"], {
        stdio: ["ignore", "pipe", "inherit"],
        env: {
          NODE_ENV: "test",
          HOST: "127.0.0.1",
          PORT: "0",
          DATA_DIR: dir,
          SUPABASE_DB_URL: uri,
        },
      });
      const [output] = await once(server.stdout, "data", {
        signal: AbortSignal.timeout(8000),
      });
      root = "http://127.0.0.1:" + output.toString().match(/port (\d+)/)[1];
      const health = await (await fetch(root + "/healthz")).json();
      assert.deepEqual(health, {
        ok: true,
        database: uri ? "postgresql" : "sqlite",
      });
    }
    async function call(route, data) {
      const response = await fetch(root + "/api/" + route, {
        method: data ? "POST" : "GET",
        headers: { cookie, "content-type": "application/json", "X-Bloom": "1" },
        body: JSON.stringify(data),
      });
      assert.equal(response.status, 200, route);
      if (response.headers.has("set-cookie"))
        cookie = response.headers.get("set-cookie").split(";")[0];
      return response.json();
    }
    await start("");
    const credentials = {
      email: "migration@example.org",
      password: "test account only",
    };
    const account = await call("auth", {
      ...credentials,
      username: "Designer",
      city: "Harare",
      register: true,
    });
    await call(
      "onboarding/provider",
      finish({ ...provider, display: "Designer" }),
    );
    const gig = await call("listing", {
      kind: "service",
      title: "Design a poster",
      description: "A custom design for your event",
      category: "Design",
      skills: "poster",
      city: "Harare",
      packages: [
        {
          price: 15,
          title: "Basic",
          deliveryTime: 2,
          revisionNumber: 1,
          shortDesc: "One custom poster",
        },
      ],
    });
    await stop();
    const pool = connectPostgres(database.uri);
    try {
      await migrate(pool, join(dir, "bloom.sqlite"), { commit: true });
    } finally {
      await pool.end();
    }
    await start(database.uri);
    const state = await call("state");
    assert.equal(state.me._id, account.id);
    assert.equal(state.listings[0]._id, gig.id);
    await call("logout", {});
    assert.equal((await call("auth", credentials)).id, account.id);
  },
);
