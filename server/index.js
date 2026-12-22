import { registerMail, mailReady, sendAlert } from "./mail.js";
import { Audit, db, newId, directory, transaction, expire } from "./models.js";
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
import { quote, categories, fit, tags, str, number, check } from "./domain.js";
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
    "This release uses SQLite. Migrate data before switching databases.",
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
expire();
setInterval(expire, 3600000).unref();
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
async function notify(user, text, path) {
  sendAlert(user).catch(() => console.error("Email alert failed"));
  const n = Notice.create({ user, text, path, seen: false });
  signal(user);
  if (vapid)
    for (const d of db.prepare("SELECT * FROM devices WHERE user=?").all(user))
      push
        .sendNotification(
          { endpoint: d.endpoint, keys: JSON.parse(d.keys) },
          JSON.stringify({ id: n._id }),
        )
        .catch((e) => {
          if ([404, 410].includes(e.statusCode))
            db.prepare("DELETE FROM devices WHERE endpoint=?").run(d.endpoint);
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
  rateLimit({ windowMs: 60000, limit: 240 }),
  express.json({ limit: "8mb" }),
);
api.use(async (req, res, next) => {
  let claims;
  try {
    claims = jwt.verify(req.cookies.bloom, secret, { algorithms: ["HS256"] });
  } catch {}
  if (
    claims &&
    db
      .prepare("SELECT 1 FROM sessions WHERE sid=? AND user=? AND end>?")
      .get(claims.sid, claims.sub, Date.now())
  ) {
    const user = User.get(claims.sub);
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
      u = User.create({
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
      [u] = User.list("doc->>'email'=?", email);
      check(
        u &&
          !u.disabled &&
          (await bcrypt.compare(b.password, u.password)) &&
          User.get(u._id).password === u.password,
        "Sign-in failed",
        401,
      );
    }
    const sid = randomUUID(),
      maxAge = 7 * 86400000;
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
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
      .json({ id: u._id });
  },
);
registerMail(api);
const participant = (o, id) => o && (o.buyerID === id || o.sellerID === id);
const allowed = (a, b) =>
  a &&
  b &&
  !a.disabled &&
  !b.disabled &&
  !a.blocked.includes(b._id) &&
  !b.blocked.includes(a._id);
const active = (l) =>
  l &&
  l.open &&
  !l.hidden &&
  (!l.deadline || Date.parse(l.deadline) > Date.now());
const publicUser = ({
  _id,
  username,
  image,
  verified,
  portfolio,
  city,
  area,
  description,
  categories,
  skills,
  available,
  remote,
}) => ({
  _id,
  username,
  image,
  verified,
  portfolio,
  city,
  area,
  description,
  categories,
  skills,
  available,
  remote,
});
api.get("/state", (req, res) => {
  const me = req.me,
    id = me?._id;
  const all = new Map(
    User.list("coalesce(doc->>'disabled',0)=0").map((u) => [u._id, u]),
  );
  const users = [...all.values()].map(publicUser);
  const listings = Listing.list(
    "coalesce(doc->>'hidden',0)=0 ORDER BY rowid DESC",
  )
    .filter((l) => all.has(l.userID) && (l.userID === id || active(l)))
    .map((l) => ({
      ...l,
      match:
        me &&
        l.userID !== id &&
        l.kind === "request" &&
        allowed(me, all.get(l.userID))
          ? fit(me, l)
          : null,
    }));
  const reviews = Order.list(
    "doc->>'status'='Completed' AND doc->'review' IS NOT NULL",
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
    listings,
    users,
    reviews,
    commission: env.COMMISSION_PERCENT === "10" ? 10 : 0,
  };
  if (me) {
    for (const l of listings) {
      if (l.urgent && l.userID === id && active(l)) {
        l.matches = users
          .filter(
            (u) => u._id !== id && allowed(me, all.get(u._id)) && fit(u, l),
          )
          .sort(
            (a, b) =>
              Number(fit(b, l).nearby) - Number(fit(a, l).nearby) ||
              fit(b, l).score - fit(a, l).score,
          )
          .map((u) => u._id);
      }
    }
  }
  if (me) {
    const { password, ...safe } = me;
    Object.assign(data, {
      me: safe,
      admin: req.admin,
      orders: Order.list(
        "doc->>'buyerID'=? OR doc->>'sellerID'=? ORDER BY doc->>'updatedAt' DESC",
        id,
        id,
      ).map((o) => publicOrder(o, id)),
      notices: Notice.list("doc->>'user'=? ORDER BY rowid DESC LIMIT 100", id),
      messages: Message.list(
        "doc->>'userID'=? OR doc->>'to'=? ORDER BY rowid",
        id,
        id,
      ),
    });
    if (req.admin) {
      data.reports = Report.list("coalesce(doc->>'closed',0)=0");
      data.staff = {
        verification: User.list("doc->>'verificationPending'=1").map(
          ({ _id, username }) => ({ _id, username }),
        ),
        fees: Order.list(
          "doc->>'commission'>0 AND doc->>'status'='Completed'",
        ).map(({ _id, sellerID, price, commission, settledAt }) => ({
          _id,
          sellerID,
          amount: (price * commission) / 100,
          settledAt,
        })),
        audit: Audit.list("1 ORDER BY rowid DESC LIMIT 60"),
        suspended: User.list("doc->>'disabled'=1").map(({ _id, username }) => ({
          _id,
          username,
        })),
        hidden: Listing.list("doc->>'hidden'=1").map(({ _id, title }) => ({
          _id,
          title,
        })),
        orders: db.prepare("SELECT count(*) n FROM orders").get().n,
        completed: db
          .prepare(
            "SELECT count(*) n FROM orders WHERE doc->>'status'='Completed'",
          )
          .get().n,
        disputes: Order.list("doc->>'status'='Disputed'").map(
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
  res.json(data);
});
api.get("/assets/:id", (req, res) => {
  const a = db.prepare("SELECT * FROM files WHERE id=?").get(req.params.id);
  check(a, "File not found", 404);
  if (a.privateOrder)
    check(
      req.me && participant(Order.get(a.privateOrder), req.me._id),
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
api.get("/events", (req, res) => {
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
  const timer = setInterval(() => {
    if (
      !db
        .prepare("SELECT 1 FROM sessions WHERE sid=? AND end>?")
        .get(req.sid, Date.now())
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
api.post("/availability", ({ me, body }, res) => {
  me.available = body.available === true;
  User.save(me);
  res.json({});
});
api.post("/logout", (req, res) => {
  db.prepare("DELETE FROM sessions WHERE sid=?").run(req.sid);
  if (typeof req.body.endpoint === "string")
    db.prepare("DELETE FROM devices WHERE user=? AND endpoint=?").run(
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
  const user = User.get(me._id);
  check(user.password === me.password, "Sign in again", 401);
  user.password = next;
  User.save(user);
  db.prepare("DELETE FROM tokens WHERE user=? AND type='reset'").run(me._id);
  db.prepare("DELETE FROM sessions WHERE user=? AND sid<>?").run(me._id, sid);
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
    db.prepare("DELETE FROM devices WHERE user=? AND endpoint=?").run(
      req.me._id,
      endpoint,
    );
  else
    db.prepare("INSERT OR REPLACE INTO devices VALUES(?,?,?)").run(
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
  function store(data, mime) {
    const id = newId();
    db.prepare("INSERT INTO files VALUES(?,?,?,?,?)").run(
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
    db.prepare("DELETE FROM files WHERE id=? AND owner=?").run(
      item.image,
      me._id,
    );
  } else {
    check(b.image, "Choose an image");
    const title = str(b.title, 2, 90),
      description = str(b.description, 1, 320);
    const image = await asset(me._id, b.image);
    me = User.get(me._id);
    check(me.portfolio.length < 8, "Limit of eight portfolio pieces");
    me.portfolio.push({ _id: newId(), title, description, image });
  }
  User.save(me);
  res.json({});
});
function preference(me, key, id, add) {
  me[key] = me[key].filter((i) => i !== id);
  if (add) me[key].push(id);
  User.save(me);
}
api.post("/block", ({ me, body: b }, res) => {
  const id = str(b.id, 24, 24);
  check(id !== me._id && User.get(id));
  preference(me, "blocked", id, b.block);
  res.json({});
});
api.post("/profile", async ({ body: b, me }, res) => {
  check(
    Array.isArray(b.categories) &&
      b.categories.every((c) => categories.includes(c)),
  );
  const image = await asset(me._id, b.image);
  me = User.get(me._id);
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
    available: b.available === true,
    remote: b.remote === true,
    alerts: b.alerts === true,
    emailAlerts: !!(b.emailAlerts && me.emailConfirmed),
  });
  if (image) me.image = image;
  User.save(me);
  res.json({});
});
api.post("/listing", async ({ body: b, me }, res) => {
  check(
    ["service", "request"].includes(b.kind) && categories.includes(b.category),
    "Choose a category",
  );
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
    data.urgent = b.urgent === true;
    data.price = number(b.price);
    data.deadline = new Date(b.deadline + "T23:59:59+02:00");
    if (data.urgent) {
      check(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.start),
        "Choose a start time",
      );
      data.start = new Date(b.start + ":00+02:00");
      data.deadline = data.start;
      data.area = data.remote ? "" : str(b.area || "", 0, 60);
    }
    check(
      data.deadline > Date.now(),
      "Choose a future closing date or start time",
    );
  }
  if (b.cover) data.cover = await asset(me._id, b.cover);
  if (b.edit) {
    check(b.kind === "service", "Only service packages can be edited");
    const l = Listing.get(str(b.edit, 24, 24));
    check(
      l && l.kind === "service" && l.userID === me._id && !l.hidden,
      "Service unavailable",
      404,
    );
    Listing.save({ ...l, ...data, open: l.open });
    return res.json({ id: l._id });
  }
  const l = Listing.create(data);
  if (l.kind === "request") {
    for (const u of User.list(
      "doc->>'available'=1 AND doc->>'alerts'=1 AND coalesce(doc->>'disabled',0)=0",
    )) {
      const m = fit(u, l);
      if (
        m &&
        u._id !== me._id &&
        !u.blocked.includes(me._id) &&
        !me.blocked.includes(u._id)
      )
        await notify(
          u._id,
          (l.urgent ? "Urgent request • " : "New brief • ") +
            l.title +
            " — " +
            m.reason,
          "/item/" + l._id,
        );
    }
  }
  res.json({ id: l._id });
});
api.post("/listing/:id/toggle", async ({ params, me, body }, res) => {
  const l = Listing.get(params.id);
  check(
    l && l.userID === me._id && !l.awarded && !l.hidden,
    "This listing cannot be changed",
    409,
  );
  l.open = body.open === true;
  check(!l.open || active(l), "This brief has expired");
  Listing.save(l);
  res.json({});
});
api.post("/save/:id", ({ params, me, body }, res) => {
  check(Listing.get(params.id), "Missing listing", 404);
  preference(me, "saved", params.id, body.save);
  res.json({});
});
api.post("/message", async ({ body: b, me }, res) => {
  const to = str(b.to, 24, 24);
  check(
    to !== me._id && allowed(me, User.get(to)),
    "Messaging unavailable",
    403,
  );
  Message.create({
    to,
    thread: [me._id, to].sort().join(":"),
    userID: me._id,
    description: str(b.text, 1, 2000),
  });
  await notify(to, "New message from " + me.username, "/messages/" + me._id);
  res.json({});
});
api.post("/seen", async ({ me }, res) => {
  db.prepare(
    "UPDATE notices SET doc=json_set(doc,'$.seen',json('true')) WHERE doc->>'user'=?",
  ).run(me._id);
  res.json({});
});
api.post("/report", async ({ me, body }, res) => {
  check(
    /^(item|person)\/[a-f0-9]{24}$/.test(body.target),
    "Invalid report target",
  );
  Report.create({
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
  User.save(me);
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
    const order = Order.get(id);
    check(
      order?.status === "Completed" && order.commission && !order.settledAt,
      "No outstanding fee",
      409,
    );
    order.settledAt = new Date();
    Order.save(order);
    await notify(
      order.sellerID,
      "Provider fee recorded as paid",
      "/order/" + id,
    );
  } else if (b.action === "resolve") {
    const report = Report.get(id);
    check(report && !report.closed, "Report unavailable", 404);
    if (report.target.startsWith("order/")) {
      const order = Order.get(report.target.slice(6));
      check(order?.status === "Disputed", "Order unavailable", 409);
      order.status = b.cancel ? "Cancelled" : "Active";
      order.history.push({
        _id: newId(),
        by: env.ADMIN_ID,
        action: "Dispute reviewed",
        text: str(b.text, 5, 800),
        at: new Date(),
      });
      Order.save(order);
      for (const uid of [order.buyerID, order.sellerID])
        notify(uid, "Dispute reviewed", "/order/" + order._id);
    }
    report.closed = true;
    Report.save(report);
  } else if (["hide", "unhide"].includes(b.action)) {
    const listing = Listing.get(id);
    check(listing, "Listing unavailable", 404);
    listing.hidden = b.action === "hide";
    listing.open = false;
    Listing.save(listing);
  } else {
    const user = User.get(id);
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
        db.prepare("DELETE FROM sessions WHERE user=?").run(id);
    }
    User.save(user);
  }
  Audit.create({ actor: env.ADMIN_ID, action: b.action, target: id });
  res.json({});
});
payments(app, api, notify);
api.post("/order", async ({ body: b, me }, res) => {
  const receipt = me._id + ":" + str(b.key, 8, 80);
  const [existing] = Order.list("doc->>'receipt'=?", receipt);
  if (existing) return res.json({ id: existing._id });
  const l = Listing.get(str(b.listing, 24, 24));
  check(active(l) && l.userID !== me._id, "Listing unavailable", 409);
  check(allowed(me, User.get(l.userID)), "New orders unavailable", 403);
  if (l.urgent)
    check(
      fit(me, l),
      "Set matching skills, location and availability in Profile first",
      409,
    );
  if (l.kind === "request")
    check(
      !Order.list(
        "doc->>'gigID'=? AND doc->>'sellerID'=? AND doc->>'status'='Pending'",
        l._id,
        me._id,
      ).length,
      "You already sent an offer",
      409,
    );
  const service = l.kind === "service",
    p = service ? l.packages.find((p) => p._id === b.package) : b;
  check(p, "Select a package");
  const buyerID = service ? me._id : l.userID,
    sellerID = service ? l.userID : me._id;
  if (!service && env.COMMISSION_PERCENT === "10")
    check(b.acceptFee, "Please accept the provider fee");
  const scope =
    (service ? p.title + " • " + p.shortDesc : l.description) +
    "\n" +
    str(b.scope, 5, 2500);
  const o = Order.create({
    commission: env.COMMISSION_PERCENT === "10" ? 10 : 0,
    used: 0,
    paid: "Unrecorded",
    start: l.start,
    area: l.area,
    city: l.city,
    remote: l.remote,
    offer: service ? undefined : str(b.scope, 5, 2500),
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
  await notify(
    l.userID,
    (service ? "Order request • " : "New offer • ") + o.title,
    "/order/" + o._id,
  );
  res.json({ id: o._id });
});
api.post("/order/:id", async ({ body: b, params, me }, res) => {
  const o = Order.get(params.id);
  check(participant(o, me._id), "Order unavailable", 404);
  const buyer = o.buyerID === me._id,
    recipient = o.kind === "service" ? !buyer : buyer;
  let change = {},
    a = b.action,
    s = o.status,
    text = str(b.text || "", 0, 2200),
    file = "";
  if (a === "Accept" && s === "Pending" && recipient) {
    if (!buyer && o.commission)
      check(b.acceptFee, "Please accept the provider fee");
    const l = Listing.get(o.gigID),
      seller = User.get(o.sellerID);
    check(
      active(l) &&
        allowed(seller, User.get(o.buyerID)) &&
        (!l.urgent || fit(seller, l)),
      "Listing or provider unavailable",
      409,
    );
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
    change.review = {
      star: number(b.star, 1, 5),
      description: str(text, 5, 800),
    };
  } else check(false, "Action unavailable. Refresh the order.", 409);
  transaction(() => {
    const current = Order.get(o._id);
    check(
      current.updatedAt === o.updatedAt &&
        current.status === o.status &&
        current.paid === o.paid,
      "Order changed. Refresh and try again.",
      409,
    );
    if (a === "Accept" && o.kind === "request") {
      const l = Listing.get(o.gigID);
      check(active(l) && !l.awarded, "This brief was already awarded", 409);
      l.awarded = o._id;
      l.open = false;
      Listing.save(l);
      for (const bid of Order.list(
        "doc->>'gigID'=? AND id<>? AND doc->>'status'='Pending'",
        o.gigID,
        o._id,
      )) {
        bid.status = "Declined";
        Order.save(bid);
        Notice.create({
          user: bid.sellerID,
          text: "Another offer was selected • " + o.title,
          path: "/order/" + bid._id,
          seen: false,
        });
      }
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
    Order.save(current);
    if (a === "Dispute")
      Report.create({ user: me._id, target: "order/" + o._id, reason: text });
  });
  if (a === "Dispute" && env.ADMIN_ID)
    await notify(env.ADMIN_ID, "New order dispute", "/admin");
  await notify(
    buyer ? o.sellerID : o.buyerID,
    a + " • " + o.title,
    "/order/" + o._id,
  );
  res.json({});
});
api.use((req, res) => res.status(404).json({ error: "Unknown route" }));
app.get("/healthz", (req, res) =>
  res.json({ ok: db.prepare("SELECT 1 ready").get().ready === 1 }),
);
app.use(express.static(resolve("client/dist")));
app.use("/assets", (req, res) => res.sendStatus(404));
app.get("/{*route}", (req, res) =>
  res.sendFile(resolve("client/dist/index.html")),
);
app.use((err, req, res, next) => {
  if (err.errcode === 2067)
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
  db.close();
  process.exit();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
