import { provider, individual, finish } from "./roles.js";
import { prepareTestDatabase } from "./postgres.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { relevance, quickGate } from "../server/domain.js";

import bcrypt from "bcryptjs";
import { once } from "node:events";
const port = Number(process.env.TEST_PORT || 4387),
  url = "http://127.0.0.1:" + port,
  root = url + "/api/";
let server, database;
const dbPath = mkdtempSync(join(tmpdir(), "bloom-"));
before(async () => {
  process.env.DATA_DIR = dbPath;
  database = await prepareTestDatabase();
  const { User, db } = await import("../server/models.js");
  const user = await User.create({
    email: "operator@example.org",
    username: "Moderator",
    password: await bcrypt.hash("only local operator", 10),
    city: "Harare",
    skills: [],
    categories: [],
    blocked: [],
    portfolio: [],
    saved: [],
  });
  await db.close();
  server = spawn(process.execPath, ["server/index.js"], {
    env: {
      ...process.env,
      NODE_ENV: "test",
      ADMIN_ID: user._id,
      SMTP_HOST: "",
      COMMISSION_PERCENT: "",
      MONGODB_URI: "",
      PAYNOW_MERCHANTS: "",
      PORT: String(port),
      HOST: "127.0.0.1",
      ORIGIN: url,
      VAPID_PUBLIC: "",
      JWT_SECRET: "local-only-test-key",
    },
    stdio: "inherit",
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(root + "state")).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error("Startup timeout");
});
after(async () => {
  if (server && server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }

  await database?.close();
  rmSync(dbPath, { recursive: true, force: true });
});
function actor() {
  let cookie = "";
  return async (path = "state", b, status = 200) => {
    const r = await fetch(root + path, {
      method: b ? "POST" : "GET",
      headers: {
        cookie,
        "Content-Type": "application/json",
        "X-Bloom": "1",
        Origin: url,
      },
      body: b ? JSON.stringify(b) : undefined,
    });
    if (r.headers.has("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    const data = r.headers.get("content-type").startsWith("image")
      ? await r.arrayBuffer()
      : await r.json();
    assert.equal(r.status, status, path + " " + data.error);
    return data;
  };
}
const service = {
  kind: "service",
  category: "Design",
  skills: "logo",
  title: "Custom logo package",
  description: "Brand and logo design for small businesses",
  city: "Harare",
  remote: true,
  packages: [
    {
      price: 55,
      title: "Standard",
      deliveryTime: 3,
      revisionNumber: 1,
      shortDesc: "One brand kit",
    },
  ],
};
const request = {
  ...service,
  kind: "request",
  deadline: "2099-01-01",
  price: 100,
};
const image =
  "data:image/png;base64," + readFileSync("client/public/192.png", "base64");
const a = actor(),
  b = actor(),
  c = actor(),
  guest = actor();
test("matching respects availability, location and synonyms", () => {
  const u = {
    available: true,
    categories: ["Design"],
    remote: true,
    city: "Mutare",
    skills: ["logo design"],
  };
  assert.equal(relevance(u, { ...request, skills: ["logo"] }).score, 100);
  assert.ok(quickGate(u, { ...request, remote: false }));
  assert.ok(quickGate({ ...u, available: false }, request));
});
test("accounts and profile", async () => {
  for (const [i, who] of [a, b, c].entries())
    await who("auth", {
      register: true,
      username: "User " + i,
      password: "local test password",
      email: i + "@example.org",
      city: "Harare",
    });
  await a("listing", request, 403);
  await a("onboarding/client", finish(individual));
  await b("onboarding/provider", finish({ ...provider, display: "Baker" }));
  await b("availability", { available: true });
  await c(
    "onboarding/provider",
    finish({
      ...provider,
      display: "Other",
      skills: ["writing"],
      categories: ["Writing"],
      services: "Writing",
    }),
  );
  assert.equal((await guest()).users[0].email, undefined);
});
test("provider portfolio and private account preferences", async () => {
  await b("portfolio", {
    image,
    title: "Company artwork",
    description: "Identity design",
  });
  const project = (await b()).me.portfolio[0];
  assert.equal(project.title, "Company artwork");
  await b("portfolio", { remove: project._id });
  assert.equal((await b()).me.portfolio.length, 0);
  await b("block", { id: (await c()).me._id, block: true });
  assert.equal((await b()).me.blocked.length, 1);
  await b("block", { id: (await c()).me._id, block: false });
});
test("packages, attachments, revision, approval, payment confirmations, review", async () => {
  const { id } = await b("listing", { ...service, cover: image });
  const l = (await a()).listings.find((l) => l._id === id);
  await guest("assets/" + l.cover);
  await a("save/" + id, { save: true });
  assert.ok((await a()).me.saved.includes(id));
  const payload = {
    listing: id,
    key: "replay-test",
    package: l.packages[0]._id,
    scope: "Green and gold please",
    price: 1,
  };
  const x = await a("order", payload),
    p = "order/" + x.id;
  assert.equal((await a("order", payload)).id, x.id);
  assert.equal((await a()).orders[0].price, 55);
  await b(p, { action: "Accept" });
  await b(p, { action: "Deliver", text: "Version one", file: image });
  const asset = (await a()).orders[0].history.at(-1).asset;
  await a("assets/" + asset);
  await c("assets/" + asset, undefined, 403);
  await guest("assets/" + asset, undefined, 403);
  await a("checkout/" + x.id, {}, 503);
  await b("checkout/" + x.id, {}, 403);
  await a(p, { action: "Request revision", text: "Make it larger" });
  await b(p, { action: "Deliver", text: "Version two" });
  await a(p, { action: "Approve" });
  await a(p, { action: "Payment sent" });
  await b(p, { action: "Receipt confirmed" });
  await a(p, { action: "Review", text: "Very helpful", star: 5 });
  assert.equal((await b()).orders[0].paid, "Both confirmed");
  assert.equal((await guest()).reviews.length, 1);
});
test("request notifies eligible provider and only one proposal wins", async () => {
  let { id } = await a("listing", request);
  assert.ok((await b()).notices.some((n) => n.path === "/item/" + id));
  assert.ok(!(await c()).notices.some((n) => n.path === "/item/" + id));
  const props = {
    listing: id,
    price: 75,
    deliveryTime: 4,
    revisionNumber: 2,
    key: "competing",
    scope: "Three colour variations",
  };
  let bids = await Promise.all([b("order", props), c("order", props)]);
  const accepted = await Promise.allSettled(
    bids.map((bid) => a("order/" + bid.id, { action: "Accept" })),
  );
  assert.equal(accepted.filter((x) => x.status === "fulfilled").length, 1);
  const orders = (await a()).orders.filter((o) => o.gigID === id);
  assert.deepEqual(orders.map((o) => o.status).sort(), ["Active", "Declined"]);
});
test("urgent offers require availability, preserve Harare time and support dispute resolution", async () => {
  const job = {
    ...request,
    urgent: true,
    remote: false,
    area: "Borrowdale",
    start: "2099-01-01T10:00",
  };
  await a("listing", { ...job, start: "2000-01-01T10:00" }, 400);
  const { id } = await a("listing", job);
  const matched = async () =>
    (await a()).listings.find((x) => x._id === id).matches;
  assert.deepEqual(await matched(), [(await b()).me._id]);
  assert.equal(
    (await guest()).listings.find((x) => x._id === id).matches,
    undefined,
  );
  const quote = {
    listing: id,
    key: "urgent-request",
    price: 95,
    deliveryTime: 1,
    revisionNumber: 0,
    scope: "Available at the requested time",
  };
  await c("order", quote, 409);
  await b("availability", { available: false });
  assert.deepEqual(await matched(), []);
  await b("order", quote, 409);
  await b("availability", { available: true });
  const offer = await b("order", quote);
  await b("order", { ...quote, key: "second-offer" }, 409);
  const path = "order/" + offer.id;
  await a(path, { action: "Accept" });
  const order = (await a()).orders.find((o) => o._id === offer.id);
  assert.equal(order.start, "2099-01-01T08:00:00.000Z");
  assert.equal(order.due, "2099-01-02T08:00:00.000Z");
  await b(path, { action: "Dispute", text: "The parties want to cancel." });
  const staff = actor();
  await staff("auth", {
    email: "operator@example.org",
    password: "only local operator",
  });
  const report = (await staff()).reports.find((r) => r.target === path);
  await staff("admin", {
    action: "resolve",
    id: report._id,
    cancel: true,
    text: "Both agreed to cancel.",
  });
  assert.equal(
    (await a()).orders.find((o) => o._id === offer.id).status,
    "Cancelled",
  );
});
test("chat, reports, pause and logout", async () => {
  await a("message", { to: (await b()).me._id, text: "Thank you" });
  assert.equal((await b()).messages.length, 1);
  await a("report", {
    target: "person/" + (await b()).me._id,
    reason: "Review my concern",
  });
  const { id } = await b("listing", service);
  await b("listing/" + id + "/toggle", { open: false });
  assert.equal(
    (await guest()).listings.find((l) => l._id === id),
    undefined,
  );
  await a("logout", {});
  assert.equal((await a()).me, undefined);
});
test("moderator report queue and activity log", async () => {
  const staff = actor();
  await staff("auth", {
    email: "operator@example.org",
    password: "only local operator",
  });
  const report = (await staff()).reports[0];
  assert.ok(report);
  await staff("admin", { action: "resolve", id: report._id });
  assert.equal((await staff()).staff.audit[0].action, "resolve");
});
test(
  "browser journey and offline reload",
  { skip: !process.env.BROWSER_TEST },
  async () => {
    const { chromium } = await import("@playwright/test");
    const browser = await chromium.launch({
      executablePath: process.env.BROWSER_PATH || undefined,
      args: ["--disable-gpu"],
    });
    try {
      let p = await browser.newPage({ viewport: { width: 390, height: 844 } });
      p.setDefaultTimeout(5500);
      p.on("pageerror", (e) => console.log(e.message));
      await p.goto(url + "/join/provider");
      const fill = (n, v) => p.locator('[name="' + n + '"]').fill(v);
      for (let [n, v] of Object.entries({
        username: "Studio 3",
        email: "ui@example.org",
        city: "Harare",
        password: "browser test only",
      }))
        await fill(n, v);
      await p.getByText("Create account", { exact: true }).click();
      await p.waitForURL("**/onboard/provider");
      for (const [role, values] of [
        ["client", individual],
        ["provider", provider],
      ]) {
        const r = await p.request.post(root + "onboarding/" + role, {
          data: finish(values),
          headers: { "X-Bloom": "1" },
        });
        assert.ok(r.ok());
      }
      await p.goto(url + "/work");
      await p
        .locator("main")
        .getByText("List a service", { exact: true })
        .click();
      for (let [n, v] of Object.entries({
        title: "A new logo",
        description: "Two designs and logo options",
        shortDesc0: "Digital graphics",
        price0: "50",
        deliveryTime0: "3",
      }))
        await fill(n, v);
      await p.getByText("Publish", { exact: true }).click();
      await p.waitForURL("**/item/*");
      await p.getByText("Pause listing").waitFor();
      assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
      await p.getByText("Edit service →").click();
      await fill("price0", "85");
      await p.getByText("Publish", { exact: true }).click();
      await p.getByText("US$85", { exact: true }).waitFor();
      for (const [route, txt] of [
        ["payments", "Payment records"],
        ["profile", "Portfolio"],
        ["messages", "Messages"],
        ["alerts", "Alerts"],
        ["help", "How BasaBloom works"],
      ]) {
        await p.goto(url + "/" + route);
        await p
          .locator("main")
          .getByText(txt, { exact: true })
          .first()
          .waitFor();
        assert.equal(
          await p.evaluate(() => document.body.scrollWidth),
          390,
          route,
        );
      }
      await p.goto(url + "/post/urgent");
      await fill("title", "Timed design project");
      await fill(
        "description",
        "On site in Borrowdale for an identity consultation.",
      );
      await fill("area", "Borrowdale");
      await fill("price", "85");
      await fill("start", "2099-01-01T10:00");
      await p.getByText("Publish", { exact: true }).click();
      await p.waitForURL("**/item/*");
      await p.getByText(/Available matches/).waitFor();
      assert.equal(await p.evaluate(() => document.body.scrollWidth), 390);
      await p.goto(url + "/browse?q=logo");
      await p.getByText("A new logo", { exact: true }).waitFor();
      await p.waitForFunction(() => !!navigator.serviceWorker.controller);
      assert.equal(
        await p.evaluate(async () => !!(await caches.match("/maskable.png"))),
        true,
      );
      await p.context().setOffline(true);
      await p.reload();
      await p.getByText(/Offline • Recent public/).waitFor();
      await p.getByText("A new logo", { exact: true }).waitFor();
      assert.equal(
        await p.evaluate(() =>
          localStorage.getItem("bloom-public").includes("ui@example.org"),
        ),
        false,
      );
    } finally {
      await browser.close();
    }
  },
);

test("provider review queue and badge", async () => {
  await b("onboarding/provider", finish({ ...provider, display: "Baker" }));
  await b("availability", { available: true });
  await b("verification", {});
  const staff = actor();
  await staff("auth", {
    email: "operator@example.org",
    password: "only local operator",
  });
  const id = (await b()).me._id;
  assert.ok((await staff()).staff.verification.find((u) => u._id === id));
  await staff("admin", { action: "verify", id });
  assert.ok((await guest()).users.find((u) => u._id === id).verified);
  assert.equal((await b()).me.verificationPending, false);
});

test(
  "two live browsers compare, accept and deliver a timed commission",
  { skip: !process.env.BROWSER_TEST },
  async () => {
    const { chromium } = await import("@playwright/test");
    const browser = await chromium.launch({
      executablePath: process.env.BROWSER_PATH || undefined,
      args: ["--disable-gpu"],
    });
    try {
      async function login(email) {
        const page = await browser.newPage({
          viewport: { width: 390, height: 844 },
        });
        page.setDefaultTimeout(7000);
        page.on("dialog", (d) => d.accept());
        await page.goto(url + "/login");
        await page.locator("[name=email]").fill(email);
        await page.locator("[name=password]").fill("local test password");
        await page
          .getByRole("button", { name: "Sign in", exact: true })
          .click();
        await page.waitForURL(/\/(hire|find)$/);
        return page;
      }
      const client = await login("0@example.org"),
        provider = await login("1@example.org");
      const brief = await c("state");
      const listing = brief.listings.find(
        (l) => l.title === "Timed design project",
      );
      assert.ok(listing);
      const customer = await browser.newPage();
      customer.setDefaultTimeout(7000);
      customer.on("dialog", (d) => d.accept());
      await customer.goto(url + "/login?next=/item/" + listing._id);
      await customer.locator("[name=email]").fill("ui@example.org");
      await customer.locator("[name=password]").fill("browser test only");
      await customer
        .getByRole("button", { name: "Sign in", exact: true })
        .click();
      await customer.getByText("Compare offers · 0").waitFor();
      await provider.goto(url + "/item/" + listing._id);
      await provider.locator("[name=scope]").fill("Design handover at ten");
      await provider.locator("[name=price]").fill("75");
      await provider.locator("[name=deliveryTime]").fill("1");
      await provider.getByText("Counteroffer", { exact: true }).click();
      await provider.waitForURL("**/order/*");
      await customer.getByText("Review offer", { exact: true }).click();
      await customer.getByText("Accept", { exact: true }).click();
      await provider
        .getByLabel("Delivery notes or secure file link")
        .fill("Brand package delivery");
      await provider.getByText("Deliver", { exact: true }).click();
      await customer.getByText("Approve", { exact: true }).click();
      await provider.getByText("Completed", { exact: true }).waitFor();
      await client.goto(provider.url());
      await client.locator("main .empty").waitFor();
    } finally {
      await browser.close();
    }
  },
);
