import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
const origin = "http://localhost:3100";
function account() {
  let cookie = "";
  return async (
    path: string,
    data?: object,
    status = 200,
    key = crypto.randomUUID(),
  ) => {
    const res = await fetch(origin + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        origin,
        cookie,
        "X-Basqo": "1",
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify(data),
    });
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    if (res.status !== status)
      throw Error(
        path +
          " expected " +
          status +
          " got " +
          res.status +
          " " +
          (await res.text()).slice(0, 150),
      );
    return res.headers.get("content-type")?.includes("json")
      ? res.json()
      : Buffer.from(await res.arrayBuffer());
  };
}
const c = account(),
  a = account(),
  b = account(),
  other = account(),
  password = crypto.randomUUID();
const emails: string[] = [];
for (const run of [c, a, b, other]) {
  const email = crypto.randomUUID() + "@example.org";
  emails.push(email);
  const x = await run("auth/join", { email, password, name: "Demo" });
  await run("auth/verify", { code: x.code });
  await run("auth/verify", { code: x.code }, 409);
  await run("profile/client", { area: "Harare", type: "Individual" });
  if (run !== c)
    await run("profile/provider", {
      area: "Harare",
      mode: "Both",
      category: "Photography",
      skills: "Photo",
      rate: 10,
      bio: "Test",
      languages: "English",
      schedule: "Day",
    });
}
console.log("Accounts and role setup passed");
const terms = {
  area: "Harare",
  category: "Photography",
  scope: "Café · photography ".repeat(280),
  title: "Portrait",
  cents: 40,
  mode: "On-site",
  revisions: 1,
  delivery: "Tomorrow",
  kind: "standard",
};
const { id: post } = await c("jobs", terms);
const pdf = await c("exports/" + post);
assert.ok((await PDFDocument.load(pdf)).getPageCount() > 1);
writeFileSync(".data/test/brief.pdf", pdf);
const bid = {
  post,
  version: 1,
  scope: "Portrait",
  delivery: "Friday",
  cents: 39,
};
const f = await a("offers", bid),
  g = await b("offers", bid);
assert.equal((await other("state")).offers.length, 0);
await other("accept", { post, id: f.id, version: 1 }, 403);
const settled = await Promise.allSettled(
  [f, g].map((x) => c("accept", { post, id: x.id, version: 1 })),
);
assert.equal(settled.filter((x) => x.status === "fulfilled").length, 1);
const provider = settled[0].status === "fulfilled" ? a : b;
const { id } = await c("accept", {
  post,
  version: 1,
  id: provider === a ? f.id : g.id,
});
assert.equal((await c("state")).orders.length, 1);
await other("messages/" + post, undefined, 403);
await c("reviews", { id, action: "review", body: "Great", rating: 5 }, 409);
await provider("orders", { id, action: "start" });
await provider("orders", {
  id,
  action: "deliver",
  body: "Finished",
  image:
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
});
const file = (await c("messages/" + post))[1].file;
await other("files/" + file, undefined, 403);
await c("files/" + file);
await c("orders", { id, action: "revise", body: "Adjust color" });
await provider("orders", { id, action: "deliver", body: "Done" });
await c("orders", { id, action: "revise", body: "Again" }, 409);
await c("orders", { id, action: "approve" });
await c("reviews", { id, action: "review", body: "Great", rating: 5 });
await c("reviews", { id, action: "review", body: "Great", rating: 5 }, 409);
await c("payments", { id, action: "report" });
await provider("payments", { id, action: "confirm" });
console.log(
  "Concurrency, long PDF, delivery, file privacy, reviews and reports passed",
);
const later = (m: number) => new Date(Date.now() + m * 60000).toISOString();
const job = await c("jobs", {
  ...terms,
  kind: "quick",
  expires: later(5),
  start: later(10),
});
await a("offers", { ...bid, post: job.id, eta: "10 min" }, 409);
await a("availability", { minutes: 60 });
const quick = await a("offers", { ...bid, post: job.id, eta: "10 min" });
const hire = await c("accept", { post: job.id, id: quick.id, version: 1 });
await c("orders", { id: hire.id, action: "dispute", body: "Issue" });
const service = await a("services", { ...terms, kind: "service" });
const request = {
  id: service.id,
  version: 1,
  body: "Private",
  index: 0,
  start: later(500),
};
const req = await c("requests", request);
await a("offers", { post: req.id, version: 1 });
const inquiry = await c("requests", {
  ...request,
  start: later(800),
  quote: true,
});
const quote = await a("offers", { ...bid, post: inquiry.id });
await c("accept", { post: inquiry.id, version: 1, id: quote.id });
const job2 = await c("jobs", terms);
const stale = await a("offers", { ...bid, post: job2.id });
await c("jobs", { ...terms, id: job2.id, version: 1, cents: 70 });
await c("accept", { post: job2.id, version: 1, id: stale.id }, 409);
await c("staff", undefined, 403);
const reset = await other("auth/recover", { email: emails[3] });
await other("auth/reset", { code: reset.code, password });
assert.equal((await other("state")).me, null);
console.log(
  "Quick, package, custom quote, dispute, stale terms, staff denial and reset passed",
);
const { Pool } = await import("pg");
const { readFileSync } = await import("node:fs");
const { generateSecret, generateSync } = await import("otplib");
const db = new Pool({
  database: "postgres",
  user: "postgres",
  host: "127.0.0.1",
  port: 55433,
  password: readFileSync(".data/test/key", "utf8"),
});
try {
  const staff = account(),
    secret = generateSecret();
  await db.query(
    "update basqo.accounts set role='support',mfa=$1 where email=$2",
    [secret, emails[3]],
  );
  await staff(
    "auth/login",
    { email: emails[3], password, otp: "invalid" },
    403,
  );
  await staff("auth/login", {
    email: emails[3],
    password,
    otp: generateSync({ secret }),
  });
  const report = (await staff("staff")).reports.find(
    (r: { subject: string }) => r.subject === hire.id,
  );
  assert.ok(report);
  await staff(
    "staff",
    { id: report.id, reason: "Test decision", hide: true },
    403,
  );
  await staff("staff", { id: report.id, reason: "Test decision" });
  await staff("messages/" + post, undefined, 403);
  const exp = await c("jobs", {
    ...terms,
    kind: "quick",
    expires: later(4),
    start: later(120),
  });
  await db.query(
    "update basqo.posts set expires=now()-interval '1 minute' where id=$1",
    [exp.id],
  );
  await a("offers", { ...bid, post: exp.id, eta: "soon" }, 409);
  console.log("Staff MFA, privilege boundaries and server expiry passed");
} finally {
  await db.end();
}
