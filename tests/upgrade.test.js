import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { readFileSync, mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import * as push from "web-push";
import { prepareTestDatabase } from "./postgres.js";
import { provider, individual, finish } from "./roles.js";
import { quickGate, rank, relevance, tags } from "../server/domain.js";
import { suggest } from "../server/assist.js";

const dir = mkdtempSync(join(tmpdir(), "bloom-upgrade-"));
process.env.DATA_DIR = dir;
process.env.SUPABASE_DB_URL = "";
const { profile } = await import("../server/profiles.js"),
  { jobTerms } = await import("../server/jobs.js");
let server, base, database;
const photographer = {
  ...provider,
  display: "Tariro Studio",
  title: "Event photographer",
  services: "Wedding photography",
  skills: ["event photography", "portraits"],
  categories: ["Photography"],
  areas: "Harare, Avondale",
};
const job = {
  kind: "request",
  title: "Photograph a garden event",
  description: "Capture the ceremony and deliver edited photos.",
  category: "Photography",
  skills: "event photography",
  city: "Harare",
  area: "Avondale",
  price: 120,
  deadline: "2099-01-01",
};
const quick = {
  ...job,
  urgent: true,
  start: "2099-01-01T14:00",
  duration: 90,
  expiry: "2099-01-01T13:30",
};
const bid = (id) => ({
  listing: id,
  scope: "Edited digital gallery",
  price: 120,
  deliveryTime: 2,
  revisionNumber: 1,
  key: randomUUID(),
  eta: "At 14:00",
});
before(async () => {
  database = await prepareTestDatabase();
  const keys = push.generateVAPIDKeys();
  server = spawn(process.execPath, ["server/index.js"], {
    env: {
      NODE_ENV: "test",
      HOST: "127.0.0.1",
      PORT: "0",
      DATA_DIR: dir,
      SUPABASE_DB_URL: process.env.SUPABASE_DB_URL || "",
      VAPID_PUBLIC: keys.publicKey,
      VAPID_PRIVATE: keys.privateKey,
      VAPID_CONTACT: "mailto:local@example.org",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const [out] = await once(server.stdout, "data", {
    signal: AbortSignal.timeout(20000),
  });
  base = "http://127.0.0.1:" + out.toString().match(/port (\d+)/)[1];
});
after(async () => {
  if (server?.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  await (await import("../server/models.js")).db.close();
  await database?.close();
  rmSync(dir, { force: true, recursive: true });
});
const account = (role) => ({
  role,
  email: randomUUID() + "@example.org",
  register: true,
  password: "local account only",
  username: "Studio",
  city: "Harare",
});
async function actor(role, values) {
  let cookie = "";
  async function call(path = "state", b, code = 200) {
    const response = await fetch(base + "/api/" + path, {
      method: b ? "POST" : "GET",
      headers: { cookie, "Content-Type": "application/json", "X-Bloom": "1" },
      body: b && JSON.stringify(b),
    });
    if (response.headers.has("set-cookie"))
      cookie = response.headers.get("set-cookie").split(";")[0];
    const result = await response.json();
    assert.equal(
      response.status,
      code,
      path + " " + JSON.stringify(result.error),
    );
    return result;
  }
  call.id = (await call("auth", account(role))).id;
  if (values) await call("onboarding/" + role, finish(values));
  return call;
}
test("AI consent, failure and constrained suggestions", async (t) => {
  const input = "I shoot weddings and edit videos in Harare";
  const fallback = await suggest(input, "provider", true, {});
  assert.deepEqual(fallback.skills, ["event photography", "video editing"]);
  assert.ok(fallback.questions.some((x) => x.includes("travel")));
  const env = { AI_API_KEY: "isolated fixture" };
  const mock = t.mock.method(globalThis, "fetch", async () => {
    throw Error("unavailable");
  });
  assert.equal(
    (await suggest(input, "provider", false, env)).source,
    "Local suggestions",
  );
  await suggest("Please visit 17 Example Road", "client", true, env);
  assert.equal(mock.mock.callCount(), 0);
  assert.equal(
    (await suggest(input, "provider", true, env)).source,
    "Local suggestions",
  );
  assert.equal(mock.mock.callCount(), 1);
  const answer = (x) =>
    new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(x) } }],
      }),
    );
  mock.mock.mockImplementation(async () =>
    answer({ ...fallback, description: "I have 15 years of experience." }),
  );
  assert.equal(
    (await suggest(input, "provider", true, env)).source,
    "Local suggestions",
  );
  mock.mock.mockImplementation(async () => answer(fallback));
  assert.equal(
    (await suggest(input, "provider", true, env)).source,
    "AI suggestions",
  );
});
test("profile rules, deterministic relevance, stale presence, conflicts and expiry", () => {
  assert.throws(() =>
    profile("client", { ...individual, business: true }, true),
  );
  assert.throws(() =>
    profile("provider", { ...photographer, skills: [] }, true),
  );
  assert.throws(() => jobTerms({ ...quick, expiry: "2099-01-01T16:00" }));
  assert.deepEqual(tags(["JS", "javascript", "Puppet theatre"]), [
    "javascript",
    "puppet theatre",
  ]);
  const u = {
    ...photographer,
    _id: "user",
    roles: { provider: { ...photographer, completed: true } },
    available: true,
    until: new Date(Date.now() + 600000).toISOString(),
  };
  const l = {
    ...quick,
    ...jobTerms(quick),
    skills: ["event photography"],
    open: true,
    userID: "buyer",
  };
  assert.equal(relevance({ ...u, available: false }, l).score, 100);
  assert.equal(quickGate(u, l), null);
  assert.ok(quickGate({ ...u, roles: {}, available: true }, l));
  assert.ok(quickGate({ ...u, until: "2000-01-01" }, l));
  assert.ok(quickGate(u, { ...l, deadline: "2000-01-01" }));
  assert.ok(quickGate(u, l, [{ ...l, status: "Active" }]));
  assert.equal(quickGate(u, { ...l, remote: true, city: "Mutare" }), null);
  assert.deepEqual(
    ["b", "a"]
      .map((_id) => ({ _id, createdAt: "same" }))
      .sort(rank)
      .map((u) => u._id),
    ["a", "b"],
  );
});
test("onboarding, discovery, privacy, conversions, retries and atomic award", async () => {
  const [buyer, a, b, other] = await Promise.all([
    actor("client"),
    actor("provider", photographer),
    actor("provider", photographer),
    actor("provider", provider),
  ]);
  await buyer("listing", job, 403);
  await buyer("availability", { available: true }, 403);
  await buyer(
    "onboarding/client",
    finish({ ...individual, business: true }),
    400,
  );
  await buyer(
    "onboarding/client",
    finish({
      ...individual,
      business: true,
      company: "Bloom",
      companyBio: "Local business",
      position: "Owner",
      location: "Harare",
      industry: "Retail",
      communication: "Phone",
      phone: "+263770000000",
    }),
  );
  await buyer("listing", { ...job, kind: "service" }, 403);
  const { id } = await buyer("listing", job);
  const odd = await buyer("listing", {
    ...job,
    category: "Trades",
    title: "Install outdoor taps",
    skills: "plumbing",
    city: "Mutare",
    remote: true,
  });
  const rec = await a("state?feed=request&tab=you");
  assert.equal(rec.feed[0], id);
  assert.equal((await a("state?feed=request&tab=all")).feed[0], odd.id);
  assert.ok(!JSON.stringify(rec).includes("263770000000"));
  const proposal = await a("order", bid(odd.id));
  await a("order/" + proposal.id, { action: "Cancel" });
  await buyer("listing", { ...quick, edit: id });
  await a("availability", { available: true });
  await a("availability", { available: true });
  assert.equal(
    (await a()).notices.filter((n) => n.type === "quick" && n.entity === id)
      .length,
    1,
  );
  assert.equal((await b()).notices.filter((n) => n.type === "quick").length, 0);
  await other("availability", { available: true });
  assert.equal(
    (await other()).notices.filter((n) => n.type === "quick").length,
    0,
  );
  await other("pass/" + id, {});
  assert.equal((await other("state?feed=request&tab=quick")).total, 0);
  await b("availability", { available: true });
  await b("order", { ...bid(id), posted: true, price: 1 }, 409);
  const offer = bid(id);
  const [x, retry, y] = await Promise.all([
    a("order", offer),
    a("order", offer),
    b("order", { ...bid(id), price: 135 }),
  ]);
  assert.equal(x.id, retry.id);
  const state = await buyer();
  assert.equal(
    state.notices.filter((n) => n.entity === id && n.type === "offer").length,
    2,
  );
  await buyer("seen", { id: state.notices[0]._id });
  assert.equal((await buyer()).notices[0].seen, true);
  await b("seen", { id: state.notices[0]._id }, 404);
  await buyer("order/" + x.id, { action: "Accept", price: 115 }, 409);
  await a("availability", { available: false });
  await buyer("order/" + x.id, { action: "Accept" }, 409);
  await a("availability", { available: true });
  const results = await Promise.allSettled(
    [x, y].map((o) => buyer("order/" + o.id, { action: "Accept" })),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const orders = (await buyer()).orders.filter((o) => o.gigID === id);
  assert.deepEqual(orders.map((o) => o.status).sort(), ["Active", "Declined"]);
  const winner = orders.find((o) => o.status === "Active");
  await buyer("order/" + winner._id, { action: "Accept" });
  assert.equal(winner.price, winner.sellerID === a.id ? 120 : 135);
  await buyer("listing", { ...job, edit: id }, 409);
  await buyer("block", { id: b.id, block: true });
  const next = await buyer("listing", { ...quick, start: "2099-01-02T12:00" });
  assert.equal(
    (await b()).listings.some((l) => l._id === next.id),
    false,
  );
  await buyer("listing/" + next.id + "/toggle", { close: true });
  await buyer("onboarding/provider", finish(provider));
  assert.ok((await buyer()).orders.some((o) => o._id === winner._id));
});
test(
  "independent client and providers exchange live replies and complete work",
  { skip: !process.env.BROWSER_TEST },
  async (t) => {
    const { chromium } = await import("@playwright/test");
    const browser = await chromium.launch({
      executablePath: process.env.BROWSER_PATH || undefined,
    });
    t.after(() => browser.close());
    const errors = [];
    const pages = await Promise.all(
      [360, 390, 768].map(async (width) => {
        const p = await browser.newPage({ viewport: { width, height: 880 } });
        p.on("dialog", (d) => d.accept());
        p.on("pageerror", (e) => errors.push(e.message));
        p.setDefaultTimeout(16000);
        return p;
      }),
    );
    const [a, b, c] = pages;
    const fill = async (p, obj) => {
      for (const [n, v] of Object.entries(obj))
        await p
          .locator('[name="' + n + '"]')
          .first()
          .fill(v);
    };
    const button = (p, name) =>
      p.getByRole("button", { name, exact: true }).click();
    const call = async (p, path = "state", data) => {
      const r = await p.request.fetch(base + "/api/" + path, {
        method: data ? "POST" : "GET",
        headers: { "X-Bloom": "1" },
        data,
      });
      const out = await r.json();
      assert.ok(r.ok(), path + " " + out.error);
      return out;
    };
    const shots = async (p, section) => {
      for (const width of [360, 390, 768, 1440]) {
        await p.setViewportSize({ width, height: width > 800 ? 1000 : 900 });
        await p.evaluate(() => document.fonts.ready);
        assert.equal(
          await p.evaluate(() => document.body.scrollWidth),
          width,
          section,
        );
        if (process.env.BLOOM_SHOTS) {
          mkdirSync(process.env.BLOOM_SHOTS, { recursive: true });
          await p.screenshot({
            path: join(process.env.BLOOM_SHOTS, section + "-" + width + ".png"),
            animations: "disabled",
          });
        }
      }
    };
    const next = async (p, title) => {
      await button(p, "Continue");
      await p.getByRole("heading", { name: title, exact: true }).waitFor();
    };
    await a.goto(base + "/join/provider");
    await fill(a, {
      username: "Rudo Creative",
      city: "Harare",
      email: account().email,
      password: "local photographer",
    });
    await button(a, "Create account");
    await fill(a, { given: "Rudo", surname: "Moyo", area: "Avondale" });
    await next(a, "Services");
    await a.reload();
    await a.getByText("Help me describe my work").click();
    await a
      .getByLabel("Describe it in your own words")
      .fill("I shoot weddings and edit videos in Harare");
    await button(a, "Get suggestions");
    await a.getByText("Local suggestions").waitFor();
    await button(a, "Apply categories");
    await button(a, "Apply skills");
    await button(a, "Apply introduction");
    await fill(a, {
      services: "Event photography and video editing",
      title: "Photographer",
      languages: "Shona, English",
      description: "I document weddings and events for families around Harare.",
    });
    await a.getByLabel("Search skills").fill("Zine photography");
    await button(a, "Add my own skill");
    await next(a, "Preferences");
    await fill(a, { usual: "Afternoons" });
    await next(a, "Preview");
    await button(a, "Finish setup");
    await a.waitForURL("**/find");
    assert.ok((await call(a)).me.skills.includes("zine photography"));
    await a.goto(base + "/post/service");
    await fill(a, {
      title: "Wedding photography package",
      description: "A two-hour photo session at your venue",
      price0: "200",
      shortDesc0: "Edited album",
      deliveryTime0: "3",
    });
    await button(a, "Publish");
    await a.waitForURL("**/item/*");
    const serviceUrl = a.url();
    await call(b, "auth", account("provider"));
    await call(
      b,
      "onboarding/provider",
      finish({ ...photographer, display: "Simba Images" }),
    );
    await c.goto(base + "/join/client");
    await fill(c, {
      username: "Makanaka Events",
      city: "Harare",
      email: account().email,
      password: "local client only",
    });
    await button(c, "Create account");
    await button(c, "Hiring for a business");
    await fill(c, { given: "Tariro", surname: "Moyo", area: "Avondale" });
    await next(c, "Hiring needs");
    await fill(c, {
      company: "Makanaka Events",
      companyBio: "Event planning in Harare",
      location: "Harare",
      industry: "Events",
      position: "Planner",
      description: "We need photographers for weddings.",
    });
    await next(c, "Preferences");
    await fill(c, { interests: "Photography" });
    await next(c, "Preview");
    await button(c, "Finish setup");
    await c.waitForURL("**/hire");
    await c.goto(serviceUrl);
    await fill(c, { scope: "Capture a wedding in Avondale" });
    await button(c, "Request order");
    await c.waitForURL("**/order/*");
    await a.goto(c.url());
    await button(a, "Accept");
    await a
      .getByLabel("Delivery notes or secure file link")
      .fill("Gallery delivered to the client.");
    await button(a, "Deliver");
    await button(c, "Approve");
    await a.getByText("Completed", { exact: true }).first().waitFor();
    await call(c, "listing", { ...job, title: "Wedding portraits in Harare" });
    await a.goto(base + "/find");
    await a.getByText("Wedding portraits in Harare").waitFor();
    await shots(a, "provider");
    await a.getByText(/Go available · 1 hour/).click();
    await a.getByText(/Available until/).waitFor();
    await call(b, "availability", { available: true });
    await Promise.all([a, b].map((p) => p.goto(base + "/requests?tab=quick")));
    await c.goto(base + "/post/urgent");
    const title = "Afternoon event photography";
    const date = new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10);
    await fill(c, {
      title,
      description: "Photograph the ceremony and deliver 30 edited images.",
      area: "Avondale",
      skills: "event photography",
      start: date + "T14:00",
      price: "150",
    });
    await c.locator("[name=category]").selectOption("Photography");
    await button(c, "Publish");
    await c.waitForURL("**/item/*");
    await c.getByText("Searching for providers").waitFor();
    await c.locator(".toast").waitFor({ state: "hidden" });
    await shots(c, "searching");
    await Promise.all(
      [a, b].map(async (p) => {
        await p.getByText(title, { exact: true }).click();
        await p.waitForURL("**/item/*");
      }),
    );
    await fill(b, { price: "175" });
    await Promise.all([
      button(a, "Accept posted price"),
      button(b, "Counteroffer"),
    ]);
    await c.getByText("Compare offers · 2").waitFor();
    const state = await call(c);
    assert.equal(
      state.notices.filter(
        (n) => n.type === "offer" && n.entity === c.url().split("/").at(-1),
      ).length,
      2,
    );
    await c.goto(base + "/hire");
    await c.getByRole("heading", { name: "Hire for your project" }).waitFor();
    await shots(c, "client");
    await c.goto(base + "/live");
    await c.getByText("Compare offers · 2").waitFor();
    await shots(c, "matching");
    await c.getByRole("button", { name: "Confirm hire" }).first().click();
    await c.getByText("Hired", { exact: true }).first().waitFor();
    await a.getByText("Active", { exact: true }).first().waitFor();
    await b.getByText("Declined", { exact: true }).first().waitFor();
    await b.context().setOffline(true);
    await b.getByText(/Connection unavailable/).waitFor();
    await b.context().setOffline(false);
    await b.goto(base + "/alerts");
    await button(b, "Mark all read");
    await b.getByText("Saved", { exact: true }).first().waitFor();
    await b.reload();
    assert.equal((await call(b)).unread, 0);
    await a.getByRole("link", { name: "Message Makanaka Events" }).click();
    await fill(a, { text: "Meet by the garden entrance" });
    await button(a, "Send message");
    await c.goto(base + "/messages/" + (await call(a)).me._id);
    await c.getByText(/Meet by the garden entrance/).waitFor();
    await a.goto(base + "/profile");
    await a.evaluate(() => {
      Notification.requestPermission = async () => "denied";
    });
    await button(a, "Enable device notifications");
    await a.getByText("Push permission is off").waitFor();
    assert.deepEqual(errors, []);
  },
);
test("expired offers, stale sessions, custom quotes and profile migration retain previous agreements", async () => {
  const [buyer, seller] = await Promise.all([
    actor("client", individual),
    actor("provider", { ...photographer, areas: "Chinhoyi", city: "Chinhoyi" }),
  ]);
  const offer = await buyer("listing", { ...quick, city: "Chinhoyi" });
  const current = async () =>
    (await buyer()).listings.find((l) => l._id === offer.id);
  assert.deepEqual((await current()).matches, []);
  await seller("availability", { available: true });
  const { id } = await seller("order", bid(offer.id));
  const { db, User, Listing } = await import("../server/models.js");
  const { connectPostgres } = await import("../server/postgres.js");
  const pool = database && connectPostgres(database.uri);
  async function patch(type, key, delta) {
    if (pool)
      await pool.query(
        "UPDATE basabloom." + type + " SET doc=doc||$1::jsonb WHERE id=$2",
        [JSON.stringify(delta), key],
      );
    else {
      const model = type === "users" ? User : Listing;
      await model.save({ ...(await model.get(key)), ...delta });
    }
  }
  try {
    const old = "2000-01-01T00:00:00.000Z";
    await patch("users", seller.id, { until: old });
    await buyer("order/" + id, { action: "Accept" }, 409);
    await seller("availability", { available: true });
    await patch("listings", offer.id, { deadline: old });
    await buyer("order/" + id, { action: "Accept" }, 409);
    await buyer("listing", { ...job, edit: offer.id });
    assert.equal((await seller()).orders[0].status, "Cancelled");
    await buyer("listing", { ...job, area: "17 Sample Road" }, 400);
    const l = await seller("listing", {
      ...job,
      kind: "service",
      packages: [
        {
          title: "Basic",
          price: 100,
          shortDesc: "A short session",
          deliveryTime: 1,
          revisionNumber: 1,
        },
      ],
    });
    const custom = { ...bid(l.id), to: buyer.id };
    await seller("custom", custom, 403);
    await buyer("message", {
      to: seller.id,
      text: "Can I book a custom session?",
    });
    const quote = await seller("custom", custom);
    await buyer("order/" + quote.id, { action: "Accept" });
    await patch("users", seller.id, {
      roles: null,
      portal: null,
      available: true,
    });
    assert.equal((await seller()).me.available, false);
    await seller("availability", { available: true }, 403);
    await seller("listing", job, 403);
    await seller("order/" + quote.id, {
      action: "Deliver",
      text: "Completed agreed session",
    });
    assert.equal(
      (await buyer()).orders.find((o) => o._id === quote.id).status,
      "Delivered",
    );
    if (pool) {
      for (let i = 0; i < 2; i++)
        await pool.query(readFileSync("server/upgrade.sql", "utf8"));
    }
  } finally {
    await pool?.end();
  }
});
