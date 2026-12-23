import { registerProfiles } from "./profiles.js";
import { hasContact, registerAssist } from "./assist.js";
import { catalogue } from "./feed.js";
import { afterCommit } from "./models.js";
import { jobEvents, jobTerms, schedule } from "./jobs.js";
import { registerMail, mailReady, sendAlert } from "./mail.js";
import {
  postgres,
  Audit,
  db,
  newId,
  directory,
  transaction,
  expire,
} from "./models.js";
import express from "express";
import { payments, publicOrder } from "./payments.js";
import compression from "compression";
import cookies from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import * as push from "web-push";
import sharp from "sharp";
import { randomUUID, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { User, Report, Listing, Message, Notice, Order } from "./models.js";
import {
  quote,
  categories,
  active,
  allowed,
  available,
  quickGate,
  requireRole,
  complete,
  tags,
  str,
  number,
  check,
} from "./domain.js";
const env = process.env,
  prod = env.NODE_ENV === "production";
let secret = env.JWT_SECRET;
if (
  prod &&
  (!env.ORIGIN?.startsWith("https://") || !secret || secret.length < 32)
)
  throw Error("Set HTTPS ORIGIN and JWT_SECRET (32+ characters)");
if (env.COMMISSION_PERCENT && !["0", "10"].includes(env.COMMISSION_PERCENT))
  throw Error("Choose commission of 0 or 10");
if (env.COMMISSION_PERCENT === "10" && !env.ADMIN_ID)
  throw Error("Set ADMIN_ID to manage provider fees");
if (env.MONGODB_URI)
  throw Error(
    "This release supports SQLite or PostgreSQL. Migrate data before switching databases.",
  );
if (!secret) {
  const path = resolve(directory, "key");
  if (!existsSync(path))
    writeFileSync(path, randomBytes(48).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  secret = readFileSync(path, "utf8");
}
await expire();
setInterval(
  () => expire().catch(() => console.error("Session cleanup failed")),
  3600000,
).unref();
const vapid =
  env.VAPID_PUBLIC && env.VAPID_PRIVATE && env.VAPID_CONTACT
    ? env.VAPID_PUBLIC
    : "";
if (vapid) push.setVapidDetails(env.VAPID_CONTACT, vapid, env.VAPID_PRIVATE);
const streams = new Map();
function signal(user) {
  for (const res of streams.get(user) || []) {
    res.write("data: update\n\n");
    res.flush?.();
  }
}
function broadcast() {
  for (const id of streams.keys()) signal(id);
}
async function notify(user, text, path, type = "update", unique) {
  const eventKey = unique ? user + ":" + unique : undefined;
  const n = await Notice.create(
    {
      user,
      text,
      path,
      type,
      entity: path.split("/").at(-1),
      eventKey,
      seen: false,
    },
    !!unique,
  );
  if (n)
    afterCommit(() =>
      dispatch(n).catch(() => console.error("Notification delivery failed")),
    );
}
const { publish, refresh, retire, sweep } = jobEvents(notify, broadcast);
let sweeping = false;
async function cleanup() {
  if (sweeping) return;
  sweeping = true;
  try {
    await sweep();
  } finally {
    sweeping = false;
  }
}
await cleanup();
setInterval(
  () => cleanup().catch(() => console.error("Expiry retry pending")),
  15000,
).unref();
async function dispatch(n) {
  const user = n.user;
  signal(user);
  if (
    (await User.get(user))?.roles?.client?.notifications === false &&
    ["offer", "expiry"].includes(n.type)
  )
    return;
  sendAlert(user).catch(() => console.error("Email alert failed"));
  if (vapid)
    for (const d of await db.all(
      `SELECT * FROM basabloom.devices WHERE "user"=?`,
      user,
    ))
      push
        .sendNotification(
          { endpoint: d.endpoint, keys: JSON.parse(d.keys) },
          JSON.stringify({ id: n._id }),
        )
        .catch(async (e) => {
          if ([404, 410].includes(e.statusCode))
            await db
              .run(`DELETE FROM basabloom.devices WHERE endpoint=?`, d.endpoint)
              .catch(() => console.error("Device cleanup failed"));
        });
}
const app = express(),
  api = express.Router();
app.use(
  helmet({
    strictTransportSecurity: prod ? undefined : false,
    contentSecurityPolicy: {
      directives: { "upgrade-insecure-requests": prod ? [] : null },
    },
  }),
  compression(),
  cookies(),
);
if (env.TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use("/api", api);
api.use(
  (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (req.method !== "GET") {
      check(
        req.is("application/json") && req.get("X-Bloom") === "1",
        "Use the application",
        403,
      );
      if (req.get("Origin"))
        check(
          req.get("Origin") ===
            (env.ORIGIN || req.protocol + "://" + req.get("host")),
          "Origin mismatch",
          403,
        );
    }
    next();
  },
  rateLimit({ windowMs: 60000, limit: 900 }),
  express.json({ limit: "8mb" }),
);
api.use(async (req, res, next) => {
  let claims;
  try {
    claims = jwt.verify(req.cookies.bloom, secret, { algorithms: ["HS256"] });
  } catch {}
  if (
    claims &&
    (await db.get(
      `SELECT 1 FROM basabloom.sessions WHERE sid=? AND "user"=? AND "end">?`,
      claims.sid,
      claims.sub,
      Date.now(),
    ))
  ) {
    const user = await User.get(claims.sub);
    if (user && !user.disabled) req.me = user;
    req.sid = claims.sid;
    req.admin = !!req.me && env.ADMIN_ID === req.me._id;
  }
  next();
});
api.post(
  "/auth",
  rateLimit({ windowMs: 600000, limit: 30 }),
  async (req, res) => {
    const b = req.body,
      email = str(b.email, 5, 180).toLowerCase();
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email");
    check(
      typeof b.password === "string" &&
        b.password.length >= 10 &&
        Buffer.byteLength(b.password) <= 72,
      "Use 10–72 bytes for your password",
    );
    let u;
    if (b.register === true) {
      check(
        !hasContact([b.username, b.city].join(" ")),
        "Use a public name and town without private contact details",
      );
      u = await User.create({
        portal: b.role === "provider" ? "provider" : "client",
        roles: {},
        drafts: {},
        skills: [],
        categories: [],
        blocked: [],
        saved: [],
        portfolio: [],
        alerts: true,
        email,
        username: str(b.username, 2, 50),
        password: await bcrypt.hash(b.password, 12),
        city: str(b.city, 2, 60),
        remote: true,
        available: false,
      });
    } else {
      [u] = await User.list("doc->>'email'=?", email);
      check(
        u &&
          !u.disabled &&
          (await bcrypt.compare(b.password, u.password)) &&
          (await User.get(u._id)).password === u.password,
        "Sign-in failed",
        401,
      );
    }
    if (["provider", "client"].includes(b.role) && b.role !== u.portal) {
      u.portal = b.role;
      await User.save(u);
    }
    const sid = randomUUID(),
      maxAge = 7 * 86400000;
    await db.run(
      `INSERT INTO basabloom.sessions VALUES(?,?,?)`,
      sid,
      u._id,
      Date.now() + maxAge,
    );
    res
      .cookie(
        "bloom",
        jwt.sign({ sub: u._id, sid }, secret, { expiresIn: "7d" }),
        { httpOnly: true, sameSite: "lax", secure: prod, maxAge },
      )
      .json({
        id: u._id,
        role: u.portal,
        ready: !!u.portal && complete(u, u.portal),
      });
  },
);
registerMail(api);
const participant = (o, id) => o && (o.buyerID === id || o.sellerID === id);
api.get("/state", async (req, res) => {
  const me = req.me,
    id = me?._id;
  const { output, project } = await catalogue(me, req.query);
  const reviews = (
    await Order.list("doc->>'status'='Completed' AND doc->'review' IS NOT NULL")
  ).map(({ _id, sellerID, gigID, review, createdAt }) => ({
    _id,
    sellerID,
    gigID,
    review,
    createdAt,
  }));
  const data = {
    reviewer: !!env.ADMIN_ID,
    categories,
    mailReady,
    vapid,
    ...output,
    reviews,
    commission: env.COMMISSION_PERCENT === "10" ? 10 : 0,
  };
  if (me) {
    const { password, ...safe } = me;
    const noticePage = Math.min(
      100000,
      Math.max(1, parseInt(req.query.noticePage) || 1),
    );
    const notices = await Notice.list(
      "doc->>'user'=? ORDER BY rowid DESC LIMIT 51 OFFSET ?",
      id,
      (noticePage - 1) * 50,
    );
    Object.assign(data, {
      me: { ...safe, available: available(me) },
      unread: (
        await db.get(
          "SELECT CAST(count(*) AS INTEGER) n FROM basabloom.notices WHERE doc->>'user'=? AND CAST(doc->>'seen' AS TEXT) IN ('0','false')",
          id,
        )
      ).n,
      admin: req.admin,
      orders: (
        await Order.list(
          "doc->>'buyerID'=? OR doc->>'sellerID'=? ORDER BY doc->>'updatedAt' DESC",
          id,
          id,
        )
      ).map((o) => publicOrder(o, id)),
      notices: notices.slice(0, 50),
      noticePage,
      hasMoreNotices: notices.length > 50,
      messages: await Message.list(
        "doc->>'userID'=? OR doc->>'to'=? ORDER BY rowid",
        id,
        id,
      ),
    });
    if (req.admin) {
      data.reports = await Report.list(
        "coalesce(CAST(doc->>'closed' AS TEXT),'false') NOT IN ('1','true')",
      );
      data.staff = {
        verification: (
          await User.list(
            "CAST(doc->>'verificationPending' AS TEXT) IN ('1','true')",
          )
        ).map(({ _id, username }) => ({ _id, username })),
        fees: (
          await Order.list(
            "CAST(doc->>'commission' AS INTEGER)>0 AND doc->>'status'='Completed'",
          )
        ).map(({ _id, sellerID, price, commission, settledAt }) => ({
          _id,
          sellerID,
          amount: (price * commission) / 100,
          settledAt,
        })),
        audit: await Audit.list("TRUE ORDER BY rowid DESC LIMIT 60"),
        suspended: (
          await User.list("CAST(doc->>'disabled' AS TEXT) IN ('1','true')")
        ).map(({ _id, username }) => ({
          _id,
          username,
        })),
        hidden: (
          await Listing.list("CAST(doc->>'hidden' AS TEXT) IN ('1','true')")
        ).map(({ _id, title }) => ({
          _id,
          title,
        })),
        orders: (
          await db.get(
            `SELECT CAST(count(*) AS INTEGER) n FROM basabloom.orders`,
          )
        ).n,
        completed: (
          await db.get(
            `SELECT CAST(count(*) AS INTEGER) n FROM basabloom.orders WHERE doc->>'status'='Completed'`,
          )
        ).n,
        disputes: (await Order.list("doc->>'status'='Disputed'")).map(
          ({ _id, title, price, scope, buyerID, sellerID, status }) => ({
            _id,
            title,
            price,
            scope,
            buyerID,
            sellerID,
            status,
          }),
        ),
      };
    }
  }
  data.users = project(data);
  const ids = new Set(data.users.map((u) => u._id));
  data.reviews = data.reviews.filter((r) => ids.has(r.sellerID));
  res.json(data);
});
api.get("/assets/:id", async (req, res) => {
  const a = await db.get(
    `SELECT * FROM basabloom.files WHERE id=?`,
    req.params.id,
  );
  check(a, "File not found", 404);
  if (a.privateOrder)
    check(
      req.me && participant(await Order.get(a.privateOrder), req.me._id),
      "Private file",
      403,
    );
  else res.set("Cache-Control", "public,max-age=3600");
  if (a.mime === "application/pdf") res.attachment("delivery-" + a.id + ".pdf");
  res.type(a.mime).send(Buffer.from(a.data));
});
api.use((req, res, next) => {
  check(req.me, "Sign in to continue", 401);
  next();
});
api.get("/events", async (req, res) => {
  const id = req.me._id;
  const group = streams.get(id) || new Set();
  check(group.size < 5, "Too many live connections", 429);
  streams.set(id, group);
  group.add(res);
  res.set({
    "Content-Type": "text/event-stream",
    "X-Accel-Buffering": "no",
    "Cache-Control": "private, no-cache, no-transform",
  });
  res.write("retry: 5000\n\n");
  const timer = setInterval(async () => {
    if (
      !(await db
        .get(
          `SELECT 1 FROM basabloom.sessions WHERE sid=? AND "end">?`,
          req.sid,
          Date.now(),
        )
        .catch(() => null))
    )
      return res.end();
    res.write(": keepalive\n\n");
  }, 20000);
  res.on("close", () => {
    clearInterval(timer);
    group.delete(res);
    if (!group.size) streams.delete(id);
  });
});
registerProfiles(api, asset, refresh);
registerAssist(api);
api.post("/logout", async (req, res) => {
  await db.run(`DELETE FROM basabloom.sessions WHERE sid=?`, req.sid);
  if (typeof req.body.endpoint === "string")
    await db.run(
      `DELETE FROM basabloom.devices WHERE "user"=? AND endpoint=?`,
      req.me._id,
      req.body.endpoint,
    );
  res.clearCookie("bloom").json({});
});
api.post("/password", async ({ me, sid, body }, res) => {
  check(
    typeof body.password === "string" &&
      (await bcrypt.compare(body.password, me.password)),
    "Current password is incorrect",
  );
  check(
    typeof body.next === "string" &&
      body.next.length >= 10 &&
      Buffer.byteLength(body.next) <= 72,
    "Choose 10–72 bytes",
  );
  const next = await bcrypt.hash(body.next, 12);
  const user = await User.get(me._id);
  check(user.password === me.password, "Sign in again", 401);
  user.password = next;
  await User.save(user);
  await db.run(
    `DELETE FROM basabloom.tokens WHERE "user"=? AND type='reset'`,
    me._id,
  );
  await db.run(
    `DELETE FROM basabloom.sessions WHERE "user"=? AND sid<>?`,
    me._id,
    sid,
  );
  res.json({});
});
api.post("/device", async (req, res) => {
  const { endpoint, keys, remove } = req.body;
  check(
    vapid &&
      typeof endpoint === "string" &&
      /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//.test(
        endpoint,
      ),
    "Unsupported push service",
  );
  if (remove)
    await db.run(
      `DELETE FROM basabloom.devices WHERE "user"=? AND endpoint=?`,
      req.me._id,
      endpoint,
    );
  else
    await db.run(
      `INSERT INTO basabloom.devices VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET "user"=excluded."user", keys=excluded.keys`,
      endpoint,
      req.me._id,
      JSON.stringify({
        auth: str(keys?.auth, 8, 160),
        p256dh: str(keys?.p256dh, 30, 250),
      }),
    );
  res.json({});
});
async function asset(user, base, privateOrder) {
  if (!base) return "";
  async function store(data, mime) {
    const id = newId();
    await db.run(
      `INSERT INTO basabloom.files VALUES(?,?,?,?,?)`,
      id,
      user,
      privateOrder || null,
      mime,
      data,
    );
    return id;
  }
  if (
    privateOrder &&
    typeof base === "string" &&
    base.startsWith("data:application/pdf;base64,")
  ) {
    const data = Buffer.from(base.split(",")[1], "base64");
    check(
      data.length <= 5242880 &&
        data.subarray(0, 5).toString() === "%PDF-" &&
        data.subarray(-1024).includes("%%EOF"),
      "Choose a valid PDF up to 5 MB",
    );
    return store(data, "application/pdf");
  }
  check(
    typeof base === "string" &&
      /^data:image\/(png|jpeg|webp);base64,/.test(base),
    "Choose a JPEG, PNG or WebP",
  );
  const raw = Buffer.from(base.split(",")[1], "base64");
  check(raw.length <= 5 * 1024 * 1024, "Maximum image size is 5 MB");
  const img = sharp(raw, { limitInputPixels: 25000000 });
  const meta = await img.metadata().catch(() => null);
  check(meta && ["png", "jpeg", "webp"].includes(meta.format), "Invalid image");
  const data = await img
    .rotate()
    .resize({ width: privateOrder ? 3500 : 1300, withoutEnlargement: true })
    .webp({ quality: 90 })
    .toBuffer();
  return store(data, "image/webp");
}
api.post("/portfolio", async ({ me, body: b }, res) => {
  if (b.remove) {
    const item = me.portfolio.find((i) => i._id === b.remove);
    check(item, "Portfolio item unavailable");
    me.portfolio = me.portfolio.filter((i) => i !== item);
    await db.run(
      `DELETE FROM basabloom.files WHERE id=? AND owner=?`,
      item.image,
      me._id,
    );
  } else {
    check(b.image, "Choose an image");
    check(
      !hasContact([b.title, b.description].join(" ")),
      "Remove contacts and exact addresses",
    );
    const title = str(b.title, 2, 90),
      description = str(b.description, 1, 320);
    const image = await asset(me._id, b.image);
    me = await User.get(me._id);
    check(me.portfolio.length < 8, "Limit of eight portfolio pieces");
    const link = b.link ? str(b.link, 8, 250) : "";
    check(
      !link || (/^https:\/\//.test(link) && URL.canParse(link)),
      "Choose an HTTPS link",
    );
    me.portfolio.push({ _id: newId(), title, description, image, link });
  }
  await User.save(me);
  res.json({});
});
async function preference(me, key, id, add) {
  me[key] = me[key].filter((i) => i !== id);
  if (add) me[key].push(id);
  await User.save(me);
}
api.post("/block", async ({ me, body: b }, res) => {
  const id = str(b.id, 24, 24);
  check(id !== me._id && (await User.get(id)));
  await preference(me, "blocked", id, b.block);
  res.json({});
});
api.post("/profile", async ({ body: b, me }, res) => {
  check(
    Array.isArray(b.categories) &&
      b.categories.every((c) => categories.includes(c)),
  );
  const image = await asset(me._id, b.image);
  me = await User.get(me._id);
  if (me.username !== str(b.username, 2, 50)) {
    me.verified = false;
    me.verificationPending = false;
  }
  Object.assign(me, {
    area: str(b.area || "", 0, 60),
    username: str(b.username, 2, 50),
    city: str(b.city, 2, 60),
    description: str(b.description, 0, 900),
    skills: tags(b.skills),
    categories: b.categories,
    available: false,
    remote: b.remote === true,
    alerts: b.alerts === true,
    emailAlerts: !!(b.emailAlerts && me.emailConfirmed),
  });
  check(
    !me.roles?.provider && !me.roles?.client,
    "Edit your role profile instead",
    409,
  );
  if (image) me.image = image;
  await User.save(me);
  res.json({});
});
api.post("/draft", async ({ me, body: b }, res) => {
  check(["service", "request"].includes(b.kind));
  const draft = {};
  for (const [k, v] of Object.entries(b.fields || {})) {
    check(
      /^[a-zA-Z][a-zA-Z0-9]{0,30}$/.test(k) &&
        typeof v === "string" &&
        v.length <= 3000,
    );
    draft[k] = v;
  }
  check(JSON.stringify(draft).length <= 16000);
  me.composer = { ...me.composer, [b.kind]: draft };
  await User.save(me);
  res.json({});
});
api.post("/listing", async ({ me, body: b }, res) => {
  check(
    ["service", "request"].includes(b.kind) && categories.includes(b.category),
    "Choose a category",
  );
  requireRole(me, b.kind === "request" ? "client" : "provider");
  const data = {
    kind: b.kind,
    open: true,
    packages: [],
    userID: me._id,
    title: str(b.title, 5),
    category: b.category,
    description: str(b.description, 15, 3000),
    skills: tags(b.skills),
    city: str(b.city, 2, 60),
    remote: b.remote === true,
  };
  if (b.kind === "service") {
    check(
      Array.isArray(b.packages) &&
        b.packages.length >= 1 &&
        b.packages.length <= 3,
    );
    data.packages = b.packages.map((p) => ({
      _id: newId(),
      ...quote(p),
      title: str(p.title, 2, 40),
      shortDesc: str(p.shortDesc, 3, 450),
    }));
    data.price = Math.min(...data.packages.map((p) => p.price));
  } else {
    Object.assign(data, jobTerms(b));
  }
  check(
    !hasContact(
      [
        data.title,
        data.description,
        data.area,
        data.city,
        ...data.skills,
        ...(data.preferred || []),
        data.experience,
        ...data.packages.flatMap((p) => [p.title, p.shortDesc]),
      ].join(" "),
    ),
    "Remove contact details and exact addresses before publishing",
  );
  if (b.cover) data.cover = await asset(me._id, b.cover);
  const id = await transaction(async () => {
    let l;
    if (b.edit) {
      l = await Listing.get(str(b.edit, 24, 24), true);
      check(
        l &&
          l.kind === b.kind &&
          l.userID === me._id &&
          !l.awarded &&
          !l.hidden,
        "Listing unavailable",
        409,
      );
      if (l.kind === "request")
        await retire(l, "Brief updated • submit new terms");
      const open = l.kind === "service" ? l.open : true;
      Object.assign(l, data, {
        open,
        expired: false,
        closed: false,
        version: (l.version || 1) + 1,
      });
      await Listing.save(l);
    } else l = await Listing.create({ ...data, version: 1 });
    const u = await User.get(me._id, true);
    if (u.composer?.[b.kind]) {
      delete u.composer[b.kind];
      await User.save(u);
    }
    await publish(l, u);
    return l._id;
  });
  res.json({ id });
});
api.post("/listing/:id/toggle", async ({ params, me, body: b }, res) => {
  await transaction(async () => {
    const l = await Listing.get(params.id, true);
    check(
      l && l.userID === me._id && !l.awarded && !l.hidden && !l.closed,
      "Listing unavailable",
      409,
    );
    l.open = b.open === true;
    l.closed = !l.open && b.close === true;
    if (l.open) requireRole(me, l.kind === "service" ? "provider" : "client");
    check(!l.open || active(l), "This brief has expired");
    if (!l.open && l.kind === "request")
      await retire(l, l.closed ? "Job cancelled" : "Job paused");
    await Listing.save(l);
    await publish(l, me);
  });
  res.json({});
});
api.post("/pass/:id", async ({ params, me }, res) => {
  requireRole(me, "provider");
  const l = await Listing.get(params.id);
  check(active(l) && l.urgent && l.userID !== me._id);
  me.passed = [...new Set([...(me.passed || []), l._id])];
  await User.save(me);
  res.json({});
});
api.post("/invite", async ({ me, body: b }, res) => {
  requireRole(me, "client");
  const l = await Listing.get(str(b.id, 24, 24)),
    to = await User.get(str(b.to, 24, 24));
  check(
    active(l) &&
      l.userID === me._id &&
      l.kind === "request" &&
      !l.urgent &&
      to?._id !== me._id &&
      allowed(me, to) &&
      complete(to, "provider"),
    "Invitation unavailable",
    409,
  );
  await notify(
    to._id,
    "Invitation • " + l.title,
    "/item/" + l._id,
    "invitation",
    "invite-" + l._id + "-" + (l.version || 1),
  );
  res.json({});
});
api.post("/save/:id", async ({ params, me, body }, res) => {
  check(await Listing.get(params.id), "Missing listing", 404);
  await preference(me, "saved", params.id, body.save);
  res.json({});
});
api.post("/message", async ({ body: b, me }, res) => {
  const to = str(b.to, 24, 24);
  check(
    to !== me._id && allowed(me, await User.get(to)),
    "Messaging unavailable",
    403,
  );
  await transaction(async () => {
    await Message.create({
      to,
      thread: [me._id, to].sort().join(":"),
      userID: me._id,
      description: str(b.text, 1, 2000),
    });
    await notify(
      to,
      "New message from " + me.username,
      "/messages/" + me._id,
      "message",
    );
  });
  res.json({});
});
api.post("/seen", async ({ me, body }, res) => {
  if (body.id) {
    const path = await transaction(async () => {
      const n = await Notice.get(str(body.id, 24, 24), true);
      check(n?.user === me._id, "Unknown alert", 404);
      if (!n.seen) {
        n.seen = true;
        await Notice.save(n);
      }
      return n.path;
    });
    signal(me._id);
    return res.json({ path });
  } else
    await db.run(
      postgres
        ? "UPDATE basabloom.notices SET doc=jsonb_set(doc,'{seen}','true'::jsonb) WHERE doc->>'user'=?"
        : "UPDATE basabloom.notices SET doc=json_set(doc,'$.seen',json('true')) WHERE doc->>'user'=?",
      me._id,
    );
  signal(me._id);
  res.json({});
});
api.post("/report", async ({ me, body }, res) => {
  check(
    /^(item|person)\/[a-f0-9]{24}$/.test(body.target),
    "Invalid report target",
  );
  await Report.create({
    user: me._id,
    target: str(body.target),
    reason: str(body.reason, 5, 800),
  });
  res.json({});
});
api.post("/verification", async ({ me }, res) => {
  check(env.ADMIN_ID, "No reviewer configured", 503);
  check(
    !me.verified &&
      !me.verificationPending &&
      me.categories.length &&
      me.description?.length >= 15,
    "Complete your profile with a category and a bio of 15 or more characters",
  );
  me.verificationPending = true;
  await User.save(me);
  await notify(
    env.ADMIN_ID,
    "Profile review requested • " + me.username,
    "/admin",
  );
  res.json({});
});
api.post("/admin", async ({ admin, body: b }, res) => {
  check(admin, "Staff only", 403);
  const id = str(b.id, 24, 24);
  if (b.action === "settle") {
    const order = await Order.get(id);
    check(
      order?.status === "Completed" && order.commission && !order.settledAt,
      "No outstanding fee",
      409,
    );
    order.settledAt = new Date();
    await Order.save(order);
    await notify(
      order.sellerID,
      "Provider fee recorded as paid",
      "/order/" + id,
    );
  } else if (b.action === "resolve") {
    const report = await Report.get(id);
    check(report && !report.closed, "Report unavailable", 404);
    if (report.target.startsWith("order/")) {
      const order = await Order.get(report.target.slice(6));
      check(order?.status === "Disputed", "Order unavailable", 409);
      order.status = b.cancel ? "Cancelled" : "Active";
      order.history.push({
        _id: newId(),
        by: env.ADMIN_ID,
        action: "Dispute reviewed",
        text: str(b.text, 5, 800),
        at: new Date(),
      });
      await Order.save(order);
      for (const uid of [order.buyerID, order.sellerID])
        await notify(uid, "Dispute reviewed", "/order/" + order._id);
    }
    report.closed = true;
    await Report.save(report);
  } else if (["hide", "unhide"].includes(b.action)) {
    const listing = await Listing.get(id);
    check(listing, "Listing unavailable", 404);
    listing.hidden = b.action === "hide";
    listing.open = false;
    await Listing.save(listing);
  } else {
    const user = await User.get(id);
    check(
      user && ["verify", "unverify", "restore", "suspend"].includes(b.action),
    );
    if (["verify", "unverify"].includes(b.action)) {
      user.verified = b.action === "verify";
      user.verificationPending = false;
      await notify(
        id,
        user.verified ? "Profile checked" : "Profile verification not granted",
        "/profile",
      );
    } else {
      check(id !== env.ADMIN_ID);
      user.disabled = b.action === "suspend";
      if (user.disabled)
        await db.run(`DELETE FROM basabloom.sessions WHERE "user"=?`, id);
    }
    await User.save(user);
  }
  await Audit.create({ actor: env.ADMIN_ID, action: b.action, target: id });
  res.json({});
});
payments(app, api, notify);
api.post("/custom", async ({ me, body: b }, res) => {
  requireRole(me, "provider");
  const id = str(b.listing, 24, 24),
    to = str(b.to, 24, 24);
  const receipt = me._id + ":" + str(b.key, 8, 80);
  const order = await transaction(async () => {
    const l = await Listing.get(id, true);
    const [existing] = await Order.list("doc->>'receipt'=?", receipt);
    if (existing) return existing;
    const buyer = await User.get(to, true);
    check(
      l?.kind === "service" &&
        l.userID === me._id &&
        active(l) &&
        allowed(me, buyer) &&
        me._id !== to,
      "Service unavailable",
      409,
    );
    requireRole(buyer, "client");
    check(
      (
        await Message.list(
          "doc->>'userID'=? AND doc->>'to'=? LIMIT 1",
          to,
          me._id,
        )
      ).length,
      "Wait for a client inquiry",
      403,
    );
    const commission = env.COMMISSION_PERCENT === "10" ? 10 : 0;
    check(!commission || b.acceptFee, "Accept the provider fee");
    const o = await Order.create({
      kind: "service",
      custom: true,
      title: l.title,
      gigID: id,
      sellerID: me._id,
      buyerID: to,
      receipt,
      scope: str(b.scope, 5, 2500),
      ...quote(b),
      commission,
      used: 0,
      paid: "Unrecorded",
      status: "Pending",
      history: [
        {
          _id: newId(),
          by: me._id,
          action: "Custom quote sent",
          at: new Date(),
        },
      ],
    });
    await notify(to, "Custom quote • " + o.title, "/order/" + o._id, "quote");
    return o;
  });
  res.json({ id: order._id });
});
api.post("/order", async ({ body: b, me }, res) => {
  const receipt = me._id + ":" + str(b.key, 8, 80);
  const [existing] = await Order.list("doc->>'receipt'=?", receipt);
  if (existing) return res.json({ id: existing._id });
  const l = await Listing.get(str(b.listing, 24, 24));
  check(active(l) && l.userID !== me._id, "Listing unavailable", 409);
  check(allowed(me, await User.get(l.userID)), "New orders unavailable", 403);
  requireRole(me, l.kind === "service" ? "client" : "provider");
  if (l.urgent) {
    const reason = quickGate(me, l, await schedule(me._id));
    check(!reason, reason, 409);
  }
  const service = l.kind === "service",
    p = service ? l.packages.find((p) => p._id === b.package) : b;
  check(p, "Select a package");
  const buyerID = service ? me._id : l.userID,
    sellerID = service ? l.userID : me._id;
  if (!service && env.COMMISSION_PERCENT === "10")
    check(b.acceptFee, "Please accept the provider fee");
  const note = l.urgent
    ? str(b.scope || "I can deliver the posted scope.", 1, 500)
    : str(b.scope, 5, 2500);
  const scope =
    (service ? p.title + " • " + p.shortDesc : l.description) + "\n" + note;
  const o = await transaction(async () => {
    const current = await Listing.get(l._id, true);
    const [replay] = await Order.list("doc->>'receipt'=?", receipt);
    if (replay) return replay;
    if (!service)
      check(
        !(
          await Order.list(
            "doc->>'gigID'=? AND doc->>'sellerID'=? AND doc->>'status'='Pending'",
            l._id,
            me._id,
          )
        ).length,
        "You already sent an offer",
        409,
      );
    const provider = await User.get(sellerID, true);
    check(
      allowed(provider, await User.get(buyerID)),
      "Account unavailable",
      403,
    );
    if (l.urgent)
      check(
        !quickGate(provider, current, await schedule(sellerID)),
        "No longer eligible",
        409,
      );
    if (b.posted === true)
      check(l.urgent && +b.price === l.price, "Posted price changed", 409);

    check(
      active(current) && current.updatedAt === l.updatedAt,
      "Listing changed. Refresh and try again.",
      409,
    );
    const order = await Order.create({
      urgent: !!l.urgent,
      duration: l.duration,
      end: l.end,
      version: l.version || 1,
      package: service ? p : undefined,
      eta: l.urgent
        ? str(b.eta || "At the requested start", 2, 100)
        : undefined,
      posted: !!l.urgent && +b.price === l.price,

      commission: env.COMMISSION_PERCENT === "10" ? 10 : 0,
      used: 0,
      paid: "Unrecorded",
      start: l.start,
      area: l.area,
      city: l.city,
      remote: l.remote,
      offer: service ? undefined : note,
      receipt,
      gigID: l._id,
      kind: l.kind,
      title: l.title,
      buyerID,
      sellerID,
      ...quote(p),
      scope,
      status: "Pending",
      history: [
        {
          _id: newId(),
          by: me._id,
          action: service ? "Order requested" : "Proposal sent",
          at: new Date(),
        },
      ],
    });
    if (!service && b.sample) {
      order.sample = await asset(me._id, b.sample, order._id);
      await Order.save(order);
    }
    await notify(
      l.userID,
      (service
        ? "Order request"
        : l.urgent
          ? order.posted
            ? "Posted price accepted"
            : "Counteroffer"
          : "New proposal") +
        " • " +
        order.title,
      service ? "/order/" + order._id : "/item/" + l._id,
      "offer",
    );
    return order;
  });
  res.json({ id: o._id });
});
api.post("/shortlist/:id", async ({ me, params, body }, res) => {
  const o = await Order.get(params.id);
  check(
    o?.buyerID === me._id && o.status === "Pending" && o.kind === "request",
    "Not a pending offer",
    409,
  );
  o.shortlisted = body.on === true;
  await Order.save(o);
  res.json({});
});
api.post("/order/:id", async ({ body: b, params, me }, res) => {
  const o = await Order.get(params.id);
  check(participant(o, me._id), "Order unavailable", 404);
  const buyer = o.buyerID === me._id,
    recipient = o.kind === "service" && !o.custom ? !buyer : buyer;
  let change = {},
    a = b.action,
    s = o.status,
    text = str(b.text || "", 0, 2200),
    file = "";
  if (a === "Accept" && s === "Active" && recipient)
    return res.json({ id: o._id });
  if (a === "Accept" && s === "Pending" && recipient) {
    if (!buyer && o.commission)
      check(b.acceptFee, "Please accept the provider fee");
    change = {
      status: "Active",
      due: new Date(
        (o.start ? Date.parse(o.start) : Date.now()) +
          86400000 * o.deliveryTime,
      ),
    };
  } else if (a === "Cancel" && s === "Pending") change.status = "Cancelled";
  else if (a === "Deliver" && !buyer && ["Active", "Revision"].includes(s)) {
    check(text.length >= 5, "Include delivery notes or a file link");
    file = await asset(me._id, b.file, o._id);
    change.status = "Delivered";
  } else if (
    a === "Request revision" &&
    buyer &&
    s === "Delivered" &&
    o.used < o.revisionNumber
  ) {
    check(text.length >= 5, "Describe changes");
    change = { status: "Revision", used: o.used + 1 };
  } else if (a === "Approve" && buyer && s === "Delivered")
    change.status = "Completed";
  else if (
    a === "Payment sent" &&
    buyer &&
    ["Active", "Revision", "Delivered", "Completed"].includes(s) &&
    o.paid === "Unrecorded"
  )
    change.paid = "Buyer reported";
  else if (a === "Receipt confirmed" && !buyer && o.paid === "Buyer reported")
    change.paid = "Both confirmed";
  else if (
    a === "Dispute" &&
    ["Active", "Delivered", "Revision", "Completed"].includes(s)
  ) {
    check(text.length >= 5, "Explain the issue");
    change.status = "Disputed";
  } else if (a === "Review" && buyer && s === "Completed" && !o.review) {
    check(
      !hasContact(text),
      "Remove contact details before posting your review",
    );
    change.review = {
      star: number(b.star, 1, 5),
      description: str(text, 5, 800),
    };
  } else check(false, "Action unavailable. Refresh the order.", 409);
  await transaction(async () => {
    const l = a === "Accept" ? await Listing.get(o.gigID, true) : null;
    const current = await Order.get(o._id, true);
    if (a === "Accept" && current.status === "Active") return;
    if (a === "Accept") {
      const ids = [o.sellerID, o.buyerID].sort();
      const parties = new Map();
      for (const id of ids) parties.set(id, await User.get(id, true));
      const provider = parties.get(o.sellerID),
        owner = parties.get(o.buyerID);
      check(
        active(l) &&
          allowed(provider, owner) &&
          l.userID === (o.kind === "request" ? me._id : o.sellerID) &&
          current.price === o.price &&
          (!b.price || +b.price === current.price),
        "Terms or availability changed",
        409,
      );
      if (o.custom) requireRole(owner, "client");
      if (o.kind === "request") {
        check(
          (current.version || 1) === (l.version || 1) &&
            (!o.posted || l.price === o.price),
          "Job terms changed",
          409,
        );
        if (l.urgent)
          check(
            !quickGate(provider, l, await schedule(provider._id)),
            "Provider unavailable",
            409,
          );
      }
    }
    check(
      current.updatedAt === o.updatedAt &&
        current.status === o.status &&
        current.paid === o.paid,
      "Order changed. Refresh and try again.",
      409,
    );
    if (a === "Accept" && o.kind === "request") {
      check(!l.awarded && active(l), "This brief was already awarded", 409);
      l.awarded = o._id;
      l.open = false;
      await Listing.save(l);
      await retire(l, "Another offer was selected", o._id);
      afterCommit(broadcast);
    }
    Object.assign(current, change);
    current.history.push({
      _id: newId(),
      action: a,
      by: me._id,
      text,
      asset: file,
      at: new Date(),
    });
    await Order.save(current);
    if (a === "Dispute")
      await Report.create({
        user: me._id,
        target: "order/" + o._id,
        reason: text,
      });
    const label =
      a === "Cancel"
        ? recipient
          ? "Declined"
          : "Withdrawn"
        : a === "Accept"
          ? "Hired"
          : a;
    if (a === "Dispute" && env.ADMIN_ID)
      await notify(env.ADMIN_ID, "New order dispute", "/admin", "dispute");
    await notify(
      buyer ? o.sellerID : o.buyerID,
      label + " • " + o.title,
      "/order/" + o._id,
      label,
    );
  });
  res.json({});
});
api.use((req, res) => res.status(404).json({ error: "Unknown route" }));
app.get("/healthz", async (req, res) =>
  res.json({
    ok: (await db.get("SELECT 1 AS ready")).ready === 1,
    database: postgres ? "postgresql" : "sqlite",
  }),
);
app.use(express.static(resolve("client/dist")));
app.use("/assets", (req, res) => res.sendStatus(404));
app.get("/{*route}", async (req, res) =>
  res.sendFile(resolve("client/dist/index.html")),
);
app.use((err, req, res, next) => {
  if (err.errcode === 2067 || err.code === "23505")
    return res.status(409).json({ error: "Account or request already exists" });
  if (err.name === "CastError")
    return res.status(400).json({ error: "Invalid identifier" });
  if (!err.status) console.error(err.name);
  res
    .status(err.status || 500)
    .json({ error: err.status ? err.message : "Unable to complete request" });
});
const server = app.listen(
  Number(env.PORT || 4173),
  env.HOST || "127.0.0.1",
  () => console.log("BasaBloom ready on port", server.address().port),
);
async function stop() {
  for (const group of streams.values()) for (const res of group) res.end();
  server.close();
  await db.close();
  process.exit();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
