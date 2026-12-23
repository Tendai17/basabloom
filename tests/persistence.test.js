import { provider, individual, finish } from "./roles.js";
import { prepareTestDatabase } from "./postgres.js";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

test("account, session and service survive a fresh server process", async (t) => {
  const database = await prepareTestDatabase();
  const directory = mkdtempSync(join(tmpdir(), "bloom-persistence-"));
  let server,
    url,
    cookie = "";
  async function start() {
    server = spawn(process.execPath, ["server/index.js"], {
      env: {
        ...process.env,
        NODE_ENV: "test",
        PORT: "0",
        HOST: "127.0.0.1",
        DATA_DIR: directory,
        MONGODB_URI: "",
        JWT_SECRET: "",
        SMTP_HOST: "",
        ORIGIN: "",
        PAYNOW_MERCHANTS: "",
        COMMISSION_PERCENT: "",
        VAPID_PUBLIC: "",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const [data] = await once(server.stdout, "data", {
      signal: AbortSignal.timeout(5000),
    });
    url =
      "http://127.0.0.1:" + data.toString().match(/port (\d+)/)[1] + "/api/";
  }
  async function stop() {
    if (server?.exitCode === null && server.kill()) await once(server, "exit");
  }
  t.after(async () => {
    await stop();
    await database?.close();
    rmSync(directory, { recursive: true, force: true });
  });
  async function call(route, input) {
    const r = await fetch(url + route, {
      method: input ? "POST" : "GET",
      headers: { cookie, "X-Bloom": "1", "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    assert.ok(r.ok);
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    return r.json();
  }
  await start();
  const account = await call("auth", {
    register: true,
    email: "private@example.org",
    password: "only for tests",
    username: "Artist",
    city: "Mutare",
  });
  await call("onboarding/provider", finish(provider));
  const listing = await call("listing", {
    kind: "service",
    title: "Brand design",
    city: "Mutare",
    category: "Design",
    skills: "logo",
    description: "An original design for your brand",
    packages: [
      {
        price: 10,
        deliveryTime: 1,
        revisionNumber: 0,
        title: "Starter",
        shortDesc: "One logo",
      },
    ],
  });
  await stop();
  await start();
  const state = await call("state");
  assert.equal(state.me._id, account.id);
  assert.equal(state.listings[0]._id, listing.id);
});
