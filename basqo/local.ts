import Embedded from "embedded-postgres";
import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
if (process.env.NODE_ENV === "production") throw Error("Development only");
const dir = resolve(".data", process.env.TEST_DB === "1" ? "test" : "preview");
mkdirSync(dir, { recursive: true, mode: 0o700 });
if (!existsSync(dir + "/key"))
  writeFileSync(dir + "/key", randomBytes(32).toString("hex"), { mode: 0o600 });
const password = readFileSync(dir + "/key", "utf8");
const port = process.env.TEST_DB === "1" ? 55433 : 55432;
const pg = new Embedded({
  databaseDir: dir + "/db",
  port,
  password,
  user: "postgres",
  persistent: true,
  onLog: () => {},
  postgresFlags: ["-k", dir, "-h", "127.0.0.1"],
});
if (!existsSync(dir + "/db/PG_VERSION")) await pg.initialise();
await pg.start();
process.env.LOCAL_DB =
  "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/postgres";
process.env.SESSION_KEY = password;
if (process.env.CODEX_PREVIEW_HOST)
  process.env.ORIGIN = "https://" + process.env.CODEX_PREVIEW_HOST;
await import("./migrate.ts");
await import("./server.ts");
for (const sig of ["SIGTERM", "SIGINT"])
  process.once(sig, async () => {
    await pg.stop();
    process.exit();
  });
