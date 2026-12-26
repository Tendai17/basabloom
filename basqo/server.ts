import express, { type Request, type Response } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import { resolve } from "node:path";
import { z } from "zod";
import argon from "argon2";
import { verify } from "otplib";
import nodemailer from "nodemailer";
import sharp from "sharp";
import { connect, env, local, privateStage } from "./connection.ts";
import { match, transition, type Terms, type Profile } from "./src/shared.ts";
import { documentPDF } from "./pdf.ts";
const port = Number(env.PORT || 3000),
  origin = env.ORIGIN || env.RENDER_EXTERNAL_URL || "http://localhost:" + port;
if (
  !env.SESSION_KEY ||
  env.SESSION_KEY.length < 32 ||
  (!local &&
    (!origin.startsWith("https://") ||
      new URL(origin).origin !== origin ||
      (privateStage
        ? (env.STAGING_ACCESS_KEY?.length || 0) < 32
        : !env.SMTP_URL || !env.MAIL_FROM) ||
      env.ISOLATED_STAGING !== "true"))
)
  throw Error(
    "Configure isolated staging, HTTPS origin, SMTP and a session key",
  );
const pool = connect(),
  app = express();
const digest = (s: string) =>
  createHmac("sha256", env.SESSION_KEY!).update(s).digest("hex");
const token = () => randomBytes(32).toString("hex");
const sid = (r: Request) =>
  digest(r.headers.cookie?.match(/(?:^|; )bq=([a-f0-9]{64})/)?.[1] || "");
const cookie = (r: Response, value: string) =>
  r.cookie("bq", value, {
    httpOnly: true,
    secure: origin.startsWith("https"),
    sameSite: "lax",
    maxAge: value ? 1209600000 : 0,
  });
const mail =
  local || privateStage ? null : nodemailer.createTransport(env.SMTP_URL!);
const text = z.string().trim().min(1).max(160),
  long = text.max(6000).or(z.string().trim().min(1).max(6000)),
  optional = z.string().trim().max(1000).default("");
const amount = z.coerce
  .number()
  .positive()
  .max(1000000)
  .transform((v) => Math.round(v * 100))
  .pipe(z.number().int().positive());
const mode = z.enum(["Remote", "On-site"]),
  id = z.uuid();
const profile = z.object({
  area: text,
  mode: z.enum(["Remote", "On-site", "Both"]),
  category: text,
  skills: text,
  bio: long,
  rate: amount,
  languages: text,
  schedule: text,
  portfolio: optional,
});
const terms = z.object({
  title: text,
  scope: long,
  category: text,
  area: text,
  mode,
  skills: optional,
  delivery: text,
  start: optional,
  duration: z.coerce.number().int().min(5).max(43200).default(60),
  flexibility: optional,
  cents: amount,
  revisions: z.coerce.number().int().min(0).max(20),
  exclusions: optional,
  packages: z
    .array(z.object({ title: text, scope: long, cents: amount }))
    .max(2)
    .optional(),
});
class Failure extends Error {
  constructor(
    message: string,
    public code = 409,
  ) {
    super(message);
  }
}
function ensure(
  ok: unknown,
  message = "This action is unavailable. Refresh and try again.",
  code = 409,
): asserts ok {
  if (!ok) throw new Failure(message, code);
}
app.set("trust proxy", Number(env.TRUST_PROXY || 0));
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "upgrade-insecure-requests": origin.startsWith("https") ? [] : null,
      },
    },
  }),
  (_r, res, next) => {
    res.set("X-Robots-Tag", "noindex");
    next();
  },
);
app.get("/healthz", (_r, res) => res.send("ok"));
app.get("/readyz", async (_r, res) => {
  await pool.query("select id from accounts limit 1");
  res.send("ready");
});
// Only Render health checks are public on the separate staging deployment.
if (privateStage) {
  const expected = Buffer.from(
    digest(
      "Basic " +
        Buffer.from("basqo:" + env.STAGING_ACCESS_KEY).toString("base64"),
    ),
  );
  app.use(
    rateLimit({ windowMs: 60000, limit: 20, skipSuccessfulRequests: true }),
    (r, res, next) => {
      res.set("Cache-Control", "private,no-store");
      if (
        !timingSafeEqual(
          Buffer.from(digest(r.get("authorization") || "")),
          expected,
        )
      ) {
        res.set(
          "WWW-Authenticate",
          'Basic realm="Basqo staging", charset="UTF-8"',
        );
        res
          .status(401)
          .send(
            "Private staging. Use the access key in your Render environment.",
          );
        return;
      }
      next();
    },
  );
}
app.use(
  "/api",
  (_r, res, next) => {
    res.set("Cache-Control", "private,no-store");
    next();
  },
  rateLimit({ windowMs: 60000, limit: 300 }),
  express.json({ limit: "3mb" }),
);
app.use("/api/auth", rateLimit({ windowMs: 60000, limit: 25 }));
const streams = new Map<Response, string>();
app.get("/api/events", async (r, res) => {
  const user = (
    await pool.query("select uid from sessions where id=$1 and expires>now()", [
      sid(r),
    ])
  ).rows[0];
  if (!user) return res.sendStatus(401);
  res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  streams.set(res, user.uid);
  const timer = setInterval(() => res.write(": ping\n\n"), 20000);
  res.on("close", () => {
    clearInterval(timer);
    streams.delete(res);
  });
});
function signal(uid: string) {
  for (const [res, u] of streams) if (uid === u) res.write("data: refresh\n\n");
}
app.use("/api", async (r, res) => {
  const c = await pool.connect(),
    changes = new Set<string>();
  const rows = async (sql: string, ...args: unknown[]) =>
    (await c.query(sql, args)).rows;
  const one = async (sql: string, ...args: unknown[]) =>
    (await rows(sql, ...args))[0];
  const notify = async (uid: string, body: string, path: string) => {
    await rows(
      "insert into notices(uid,body,path) values($1,$2,$3)",
      uid,
      body,
      path,
    );
    changes.add(uid);
  };
  const path = r.path.slice(1),
    [route, resource] = path.split("/"),
    write = r.method === "POST",
    b = r.body ?? {},
    session = sid(r);
  const run = async () => {
    ensure(write || r.method === "GET", "Unsupported method", 405);
    if (write)
      ensure(
        r.headers.origin === origin && r.headers["x-basqo"] === "1",
        "Reload from the original site.",
        403,
      );
    const me = await one(
      "select a.id,email,name,verified,client,provider,available,case when s.staff then role end as role from sessions s join accounts a on a.id=s.uid where s.id=$1 and s.expires>now() and active",
      session,
    );
    const uid = me?.id;
    const login = async (user: string, staff = false) => {
      const key = token();
      await rows("delete from sessions where id=$1", session);
      await rows(
        "insert into sessions(id,uid,device,staff) values($1,$2,$3,$4)",
        digest(key),
        user,
        (r.headers["user-agent"] || "").slice(0, 150),
        staff,
      );
      cookie(res, key);
      return { ok: true };
    };
    const sendCode = async (user: string, email: string, purpose: string) => {
      const code = token();
      await rows(
        "insert into tokens(id,uid,purpose) values($1,$2,$3) on conflict(uid,purpose) do update set id=excluded.id, expires=excluded.expires",
        digest(code),
        user,
        purpose,
      );
      if (mail)
        await rows(
          "insert into outbox(email,payload) values($1,$2)",
          email,
          "Basqo " + purpose + " code (20 minutes): " + code,
        );
      return {
        sent: true,
        code:
          (local && (purpose === "verify" || env.TEST_DB === "1")) ||
          (privateStage &&
            purpose === "verify" &&
            email.endsWith("@example.org"))
            ? code
            : undefined,
      };
    };
    if (write && route === "auth") {
      if (resource === "logout") {
        await rows(
          "delete from sessions where id=$1 or ($2 and uid=$3)",
          session,
          b.all === true,
          uid,
        );
        cookie(res, "");
        return {};
      }
      if (resource === "verify" || resource === "reset") {
        const t = await one(
          "delete from tokens where id=$1 and purpose=$2 and expires>now() returning uid",
          digest(text.parse(b.code)),
          resource,
        );
        ensure(t, "Invalid or expired code.");
        if (resource === "reset") {
          await rows(
            "update accounts set hash=$1 where id=$2",
            await argon.hash(z.string().min(10).max(128).parse(b.password)),
            t.uid,
          );
          await rows("delete from sessions where uid=$1", t.uid);
          return {};
        }
        ensure(uid === t.uid, "Sign in to this account first.", 403);
        await rows("update accounts set verified=true where id=$1", uid);
        return login(uid);
      }
      if (resource === "resend" && uid && !me.verified)
        return sendCode(uid, me.email, "verify");
      const email = z.email().max(254).parse(b.email).toLowerCase();
      if (privateStage) {
        ensure(
          email.endsWith("@example.org"),
          "Private staging accepts @example.org addresses only.",
          400,
        );
        ensure(
          resource !== "recover",
          "Email recovery is disabled on private staging.",
          403,
        );
      }
      const account = await one(
        "select * from accounts where email=$1 and active",
        email,
      );
      if (resource === "recover")
        return account ? sendCode(account.id, email, "reset") : { sent: true };
      const pass = z.string().min(10).max(128).parse(b.password);
      if (resource === "join") {
        const user = await one(
          "insert into accounts(name,email,hash) values($1,$2,$3) returning id",
          text.parse(b.name),
          email,
          await argon.hash(pass),
        );
        await login(user.id);
        return sendCode(user.id, email, "verify");
      }
      ensure(
        resource === "login" &&
          account &&
          (await argon.verify(account.hash, pass)),
        "Check your email and password.",
        401,
      );
      if (account.role)
        ensure(
          /^\d{6}$/.test(b.otp) &&
            account.mfa &&
            (await verify({ secret: account.mfa, token: String(b.otp || "") }))
              .valid,
          "Enter your authenticator code.",
          403,
        );
      return login(account.id, !!account.role);
    }
    const publicView = await rows(
      `select p.*,a.name,(select count(*)::int from offers where post=p.id and status='pending' and expires>now()) responses from posts p join accounts a on a.id=p.owner where (p.owner=$1 or p.target=$1 or (active and p.status='open' and p.target is null and (expires is null or expires>now())) or exists(select 1 from offers where post=p.id and provider=$1)) order by created desc,p.id`,
      uid,
    );
    if (!write && path === "state") {
      const people = await rows(
        "select id,name,provider,available from accounts where active and verified and provider is not null",
      );
      const reviews = await rows(
        "select subject,rating,body,created from reviews order by created desc",
      );
      const base = {
        me: me || null,
        local,
        privateStage,
        posts: publicView,
        people,
        reviews,
        now: Date.now(),
        orders: [],
        offers: [],
        saved: [],
        notices: [],
        sessions: [],
        reports: [],
        blocks: [],
        reviewed: [],
      };
      if (!uid) return base;
      return {
        ...base,
        orders: await rows(
          "select o.*,a.name as buyername,p.name as providername from orders o join accounts a on a.id=o.buyer join accounts p on p.id=o.provider where buyer=$1 or o.provider=$1 order by o.created desc",
          uid,
        ),
        offers: await rows(
          "select o.*,a.name from offers o join accounts a on a.id=o.provider join posts p on p.id=o.post where o.provider=$1 or p.owner=$1 order by o.created desc",
          uid,
        ),
        notices: await rows(
          "select * from notices where uid=$1 order by created desc limit 100",
          uid,
        ),
        saved: (await rows("select post from saved where uid=$1", uid)).map(
          (x) => x.post,
        ),
        blocks: (await rows("select target from blocks where uid=$1", uid)).map(
          (x) => x.target,
        ),
        reviewed: (
          await rows("select order_id from reviews where author=$1", uid)
        ).map((x) => x.order_id),
        sessions: await rows(
          "select device,expires,id=$2 as current from sessions where uid=$1 and expires>now()",
          uid,
          session,
        ),
        reports: await rows(
          "select * from reports where uid=$1 order by created desc",
          uid,
        ),
      };
    }
    ensure(uid, "Please sign in.", 401);
    const member = async (post: string) => {
      const thread = await one(
        "select p.owner,coalesce(o.provider,p.target) other from posts p left join orders o on o.post=p.id where p.id=$1",
        post,
      );
      ensure(
        thread?.other && [thread.owner, thread.other].includes(uid),
        "Private conversation.",
        403,
      );
      return thread.owner === uid ? thread.other : thread.owner;
    };
    if (!write && route === "messages") {
      await member(id.parse(resource));
      return rows(
        "select m.*,a.name,f.id as file from messages m join accounts a on a.id=m.sender left join files f on f.message=m.id where post=$1 order by created",
        resource,
      );
    }
    if (!write && route === "files") {
      const file = await one(
        "select post,data from files join messages on messages.id=files.message where files.id=$1",
        id.parse(resource),
      );
      ensure(file, "Missing file.", 404);
      await member(file.post);
      res.type("image/webp");
      return file.data;
    }
    if (!write && route === "exports") {
      const doc = await one(
        `select o.*,a.name as buyername,b.name as providername from orders o join accounts a on a.id=o.buyer join accounts b on b.id=o.provider where o.id=$1 and $2 in(o.buyer,o.provider)`,
        id.parse(resource),
        uid,
      );
      const quote = await one(
        "select f.*,p.terms,p.owner from offers f join posts p on p.id=f.post where f.id=$1 and $2 in(f.provider,p.owner)",
        resource,
        uid,
      );
      const post = publicView.find(
        (p) => p.id === resource && [p.owner, p.target].includes(uid),
      );
      ensure(doc || quote || post, "Private document.", 403);
      const item = doc || quote || post;
      const names = await rows(
        "select name from accounts where id=$1 or id=$2",
        item.owner || item.buyer,
        item.provider || item.target,
      );
      res.type("application/pdf").attachment("Basqo-" + resource + ".pdf");
      return documentPDF(
        doc ? "Agreement" : quote ? "Quote" : "Project brief",
        item,
        names.map((x) => x.name),
        origin +
          (doc ? "/orders/" + resource : "/jobs/" + (quote?.post || resource)),
      );
    }
    if (!write && path === "staff") {
      ensure(me.role, "Staff MFA required.", 403);
      return {
        reports:
          me.role === "finance"
            ? []
            : await rows("select * from reports order by created desc"),
        audit:
          me.role === "admin"
            ? await rows("select * from audit order by created desc limit 100")
            : [],
        metrics: await one(
          `select count(*) hires,count(*) filter(where status='completed') completions,count(*) filter(where status='disputed') disputes,count(*)-count(distinct buyer) repeat,(select count(*) from posts where kind in ('quick','standard') and status!='draft' and created>now()-interval '30 days') jobs from orders where created>now()-interval '30 days'`,
        ),
      };
    }
    ensure(write, "Not found", 404);
    if (path === "profile/client") {
      await rows(
        "update accounts set client=$1 where id=$2",
        z.object({ area: text, type: text, preferences: optional }).parse(b),
        uid,
      );
      return {};
    }
    if (path === "profile/provider") {
      await rows(
        "update accounts set provider=$1,available=null where id=$2",
        profile.parse(b),
        uid,
      );
      return {};
    }
    if (path === "close") {
      ensure(
        !(await one(
          "select id from orders where $1 in (buyer,provider) and status not in ('cancelled','completed')",
          uid,
        )),
        "Resolve open orders first.",
      );
      await rows("update accounts set active=false where id=$1", uid);
      await rows("delete from sessions where uid=$1", uid);
      cookie(res, "");
      return {};
    }
    if (path === "read") {
      await rows("update notices set seen=true where uid=$1", uid);
      return {};
    }
    if (path === "report") {
      await rows(
        "insert into reports(uid,subject,body) values($1,$2,$3)",
        uid,
        text.parse(b.subject),
        long.parse(b.body),
      );
      return {};
    }
    if (path === "block") {
      await rows(
        "insert into blocks values($1,$2) on conflict do nothing",
        uid,
        id.parse(b.id),
      );
      return {};
    }
    if (path === "staff") {
      ensure(
        ["admin", "safety", "support"].includes(me.role),
        "Permission denied.",
        403,
      );
      const report = await one(
        "update reports set decision=$1 where id=$2 and decision is null returning *",
        long.parse(b.reason),
        id.parse(b.id),
      );
      ensure(report);
      if (b.hide) {
        ensure(
          ["admin", "safety"].includes(me.role),
          "Permission denied.",
          403,
        );
        ensure(
          await one(
            "update posts set status='closed' where id=$1 and status='open' returning id",
            id.parse(report.subject),
          ),
        );
      }
      await rows(
        "insert into audit(uid,action,subject,reason) values($1,$2,$3,$4)",
        uid,
        b.hide ? "close listing" : "resolve report",
        report.id,
        b.reason,
      );
      await notify(report.uid, "Report decision available", "/account");
      return {};
    }
    ensure(me.verified, "Verify your email first.", 403);
    const blocked = async (a: string, d: string) =>
      ensure(
        !(await one(
          "select 1 from blocks where (uid=$1 and target=$2) or (uid=$2 and target=$1)",
          a,
          d,
        )),
        "This connection is unavailable.",
        403,
      );
    if (path === "availability") {
      ensure(me.provider, "Complete your provider profile first.");
      const minutes = z
        .union([z.literal(0), z.coerce.number().int().min(5).max(480)])
        .parse(b.minutes);
      await rows(
        "update accounts set available=case when $1::int>0 then now()+$1*interval '1 minute' end where id=$2",
        minutes,
        uid,
      );
      return {};
    }
    if (path === "saved") {
      if (
        !(await one(
          "delete from saved where uid=$1 and post=$2 returning post",
          uid,
          id.parse(b.id),
        ))
      ) {
        ensure(publicView.some((p) => p.id === b.id));
        await rows("insert into saved values($1,$2)", uid, b.id);
      }
      return {};
    }
    const lock = async (key: string) => {
      const p = await one(
        "select * from posts where id=$1 for update",
        id.parse(key),
      );
      ensure(p, "Listing unavailable.", 404);
      return p;
    };
    const invalidate = async (key: string) => {
      for (const x of await rows(
        "update offers set status='stale' where post=$1 and status='pending' returning provider",
        key,
      ))
        await notify(x.provider, "Terms changed or job closed", "/jobs/" + key);
    };
    if (path === "jobs" || path === "services") {
      const t = terms.parse(b),
        kind = z.enum(["quick", "standard", "service"]).parse(b.kind);
      ensure(
        kind === "service" ? me.provider : me.client,
        "Complete your profile first.",
      );
      const status = b.draft ? "draft" : "open";
      const expires =
        kind === "quick" ? new Date(z.iso.datetime().parse(b.expires)) : null;
      if (expires)
        ensure(
          Date.parse(t.start) >= +expires &&
            +expires > Date.now() &&
            +expires < Date.now() + 86400000,
          "Choose a future response deadline within 24 hours, before the start.",
        );
      if (b.id) {
        const p = await lock(b.id);
        ensure(
          p.owner === uid &&
            p.version === b.version &&
            p.status !== "filled" &&
            !p.target &&
            p.kind === kind &&
            p.status !== "closed",
        );
        await invalidate(b.id);
        if (kind === "service")
          for (const req of await rows(
            "update posts set status='closed' where source=$1 and kind='request' and status='open' returning id,owner",
            b.id,
          )) {
            await invalidate(req.id);
            await notify(
              req.owner,
              "Package changed. Request again.",
              "/services/" + b.id,
            );
          }
        return one(
          "update posts set terms=$1,status=$2,expires=$3,version=version+1 where id=$4 returning id",
          t,
          status,
          expires,
          b.id,
        );
      }
      return one(
        "insert into posts(owner,kind,terms,status,expires) values($1,$2,$3,$4,$5) returning id",
        uid,
        kind,
        t,
        status,
        expires,
      );
    }
    if (path === "status") {
      const p = await lock(b.id);
      ensure(
        p.owner === uid &&
          p.version === b.version &&
          p.status !== "filled" &&
          p.status !== "closed",
      );
      const s = z.enum(["paused", "open", "closed", "convert"]).parse(b.status);
      ensure(!p.target || s === "closed");
      if (s === "convert") ensure(p.kind === "quick");
      if (s === "open" && p.expires)
        ensure(
          +p.expires > Date.now(),
          "Deadline passed. Convert to standard.",
        );
      await invalidate(p.id);
      await rows(
        "update posts set status=$1,version=version+1,kind=case when $2 then 'standard' else kind end, expires=case when $2 then null else expires end where id=$3",
        s === "convert" ? "open" : s,
        s === "convert",
        p.id,
      );
      return {};
    }
    if (path === "requests") {
      ensure(me.client, "Set up hiring first.");
      const p = await lock(b.id);
      ensure(
        p.kind === "service" &&
          p.status === "open" &&
          p.owner !== uid &&
          p.version === b.version,
      );
      await blocked(uid, p.owner);
      const pkg = [p.terms, ...(p.terms.packages || [])][
        z.number().int().min(0).max(2).parse(b.index)
      ];
      ensure(pkg);
      const t = {
        ...p.terms,
        ...pkg,
        packages: [],
        start: text.parse(b.start),
        flexibility: long.parse(b.body),
      };
      const req = await one(
        "insert into posts(owner,target,kind,terms,status,source) values($1,$2,$3,$4,'open',$5) returning id",
        uid,
        p.owner,
        b.quote ? "inquiry" : "request",
        t,
        p.id,
      );
      await notify(
        p.owner,
        b.quote ? "New private inquiry" : "New booking request",
        "/jobs/" + req.id,
      );
      return req;
    }
    if (path === "invite") {
      const p = await lock(b.id);
      ensure(
        p.owner === uid &&
          p.kind === "standard" &&
          p.status === "open" &&
          b.target !== uid,
      );
      await blocked(uid, id.parse(b.target));
      await notify(b.target, "You were invited to propose", "/jobs/" + p.id);
      return {};
    }
    const schedule = async (provider: string, t: Terms, quick: boolean) => {
      const a = await one(
        "select provider,available>clock_timestamp() available from accounts where id=$1 and active and verified for update",
        provider,
      );
      ensure(a?.provider, "Provider unavailable.");
      if (quick)
        ensure(
          match(t, a.provider as Profile, a.available).eligible &&
            Date.parse(t.start) > Date.now(),
          "Check availability, skills, area and start time.",
        );
      if (t.start && Number.isFinite(Date.parse(t.start))) {
        const start = Date.parse(t.start);
        for (const { terms: x } of await rows(
          "select terms from orders where provider=$1 and status not in ('completed','cancelled')",
          provider,
        )) {
          const other = Date.parse(x.start);
          ensure(
            !(
              other < start + t.duration * 60000 &&
              other + x.duration * 60000 > start
            ),
            "This time conflicts with another booking.",
          );
        }
      }
    };
    if (["offers", "accept", "withdraw", "decline", "pass"].includes(path)) {
      const p = await lock(b.post);
      if (path === "accept" || (path === "offers" && p.kind === "request")) {
        const existing = await one(
          "select id,offer from orders where post=$1 and $2 in (buyer,provider)",
          p.id,
          uid,
        );
        if (existing && (existing.offer === b.id || p.kind === "request"))
          return existing;
      }
      ensure(
        p.kind !== "service" &&
          p.status === "open" &&
          (!p.expires || +p.expires > Date.now()) &&
          p.version === b.version,
        "Listing changed or expired. Refresh to see the latest terms.",
      );
      const buyer = uid === p.owner;
      ensure(!p.target || buyer || uid === p.target, "Private request.", 403);
      if (path === "withdraw" || path === "decline") {
        ensure(buyer === (path === "decline"));
        ensure(
          await one(
            "update offers set status=$1 where id=$2 and post=$3 and (provider=$4 or $5) and status='pending' returning id",
            buyer ? "declined" : "withdrawn",
            id.parse(b.id),
            p.id,
            uid,
            buyer,
          ),
        );
        return {};
      }
      const request = p.kind === "request";
      let offer;
      if (path === "accept") {
        ensure(buyer && !request, "Only the client can accept.", 403);
        offer = await one(
          "select * from offers where id=$1 and post=$2 and version=$3 and status='pending' and expires>clock_timestamp() for update",
          id.parse(b.id),
          p.id,
          p.version,
        );
        ensure(offer, "Offer no longer available.");
      } else {
        ensure(!buyer && me.provider, "Use a separate provider account.", 403);
        await blocked(uid, p.owner);
        await schedule(uid, p.terms, p.kind === "quick");
        await rows(
          "update offers set status='withdrawn' where post=$1 and provider=$2 and status='pending'",
          p.id,
          uid,
        );
        if (path === "pass") {
          await rows(
            "insert into offers(post,provider,version,status) values($1,$2,$3,'passed')",
            p.id,
            uid,
            p.version,
          );
          return {};
        }
        const terms = request
          ? p.terms
          : {
              cents: amount.parse(b.cents),
              scope: long.parse(b.scope),
              delivery: text.parse(b.delivery),
            };
        const eta = p.kind === "quick" ? text.parse(b.eta) : "";
        offer = await one(
          "insert into offers(post,provider,version,status,cents,scope,delivery,eta,expires) values($1,$2,$3,'pending',$4,$5,$6,$7,coalesce($8,now()+interval '7 days')) returning *",
          p.id,
          uid,
          p.version,
          terms.cents,
          terms.scope,
          terms.delivery,
          eta,
          p.expires,
        );
        if (!request) {
          await notify(p.owner, "New proposal received", "/jobs/" + p.id);
          return offer;
        }
      }
      await blocked(offer.provider, p.owner);
      ensure(
        await one(
          "select id from accounts where id=$1 and active and verified for update",
          p.owner,
        ),
      );
      await schedule(offer.provider, p.terms, p.kind === "quick");
      ensure(
        await one(
          "update offers set status='accepted' where id=$1 and expires>clock_timestamp() returning id",
          offer.id,
        ),
      );
      for (const lost of await rows(
        "update offers set status='declined' where post=$1 and status='pending' returning provider",
        p.id,
      ))
        await notify(lost.provider, "Job filled", "/work");
      await rows("update posts set status='filled' where id=$1", p.id);
      const snapshot = {
        ...p.terms,
        proposal: offer.scope,
        cents: offer.cents,
        delivery: offer.delivery,
        eta: offer.eta,
      };
      const order = await one(
        "insert into orders(post,offer,buyer,provider,terms) values($1,$2,$3,$4,$5) returning id",
        p.id,
        offer.id,
        p.owner,
        offer.provider,
        snapshot,
      );
      for (const u of [p.owner, offer.provider])
        await notify(u, "Agreement ready", "/orders/" + order.id);
      return order;
    }
    const message = async (post: string, kind: string, body: string) => {
      const m = await one(
        "insert into messages(post,sender,kind,body) values($1,$2,$3,$4) returning id",
        post,
        uid,
        kind,
        body,
      );
      if (b.image) {
        ensure(
          local,
          "Uploads disabled until private storage and scanning are configured.",
        );
        ensure(
          !(await one(
            "select 1 from files f join messages m on m.id=f.message where post=$1 offset 19",
            post,
          )),
          "Attachment limit reached.",
        );
        const img = sharp(
          Buffer.from(z.string().max(2700000).parse(b.image), "base64"),
          { limitInputPixels: 16000000 },
        );
        ensure(
          ["jpeg", "png", "webp"].includes((await img.metadata()).format),
          "Use JPEG, PNG or WebP.",
        );
        await rows(
          "insert into files values(default,$1,$2)",
          m.id,
          await img
            .resize({ width: 1600, withoutEnlargement: true })
            .webp()
            .toBuffer(),
        );
      }
    };
    if (path === "messages") {
      const other = await member(id.parse(b.post));
      await blocked(uid, other);
      await message(b.post, "message", long.parse(b.body));
      await notify(other, "New message", "/jobs/" + b.post);
      return {};
    }
    if (["orders", "payments", "reviews"].includes(path)) {
      const o = await one(
        "select * from orders where id=$1 and $2 in(buyer,provider) for update",
        id.parse(b.id),
        uid,
      );
      ensure(o, "Private agreement.", 403);
      const buyer = uid === o.buyer,
        other = buyer ? o.provider : o.buyer,
        action = text.parse(b.action);
      if (path === "reviews") {
        ensure(o.status === "completed", "Complete the order first.");
        await rows(
          "insert into reviews(order_id,author,subject,rating,body) values($1,$2,$3,$4,$5)",
          o.id,
          uid,
          other,
          z.coerce.number().int().min(1).max(5).parse(b.rating),
          long.parse(b.body),
        );
      } else if (path === "payments") {
        const next =
          buyer && action === "report" && o.payment === "unpaid"
            ? "buyer reported"
            : !buyer && action === "confirm" && o.payment === "buyer reported"
              ? "both confirmed"
              : action === "challenge" && o.payment !== "unpaid"
                ? "disputed"
                : null;
        ensure(next && o.status !== "cancelled");
        await rows("update orders set payment=$1 where id=$2", next, o.id);
        await message(o.post, "Direct payment", next + " (self-reported)");
      } else {
        ensure(!["completed", "cancelled", "disputed"].includes(o.status));
        let next = transition(
          o.status,
          action,
          buyer,
          o.terms.revisions - o.revisions,
        );
        if (action === "dispute") {
          next = "disputed";
          await rows(
            "insert into reports(uid,subject,body) values($1,$2,$3)",
            uid,
            o.id,
            long.parse(b.body),
          );
        } else if (action === "cancel" && !o.cancel_by) {
          await rows("update orders set cancel_by=$1 where id=$2", uid, o.id);
          next = o.status;
        } else if (
          action === "agree cancellation" &&
          o.cancel_by &&
          o.cancel_by !== uid
        )
          next = "cancelled";
        else if (action === "keep working" && o.cancel_by) {
          await rows("update orders set cancel_by=null where id=$1", o.id);
          next = o.status;
        }
        ensure(next);
        await rows(
          "update orders set status=$1,revisions=revisions+$2 where id=$3",
          next,
          action === "revise" ? 1 : 0,
          o.id,
        );
        await message(
          o.post,
          action,
          ["deliver", "revise", "dispute", "cancel"].includes(action)
            ? long.parse(b.body)
            : next,
        );
      }
      await notify(other, "Order updated", "/orders/" + o.id);
      return {};
    }
    throw new Failure("Not found", 404);
  };
  try {
    await c.query("begin");
    const key = r.headers["idempotency-key"];
    const user =
      write && key
        ? await one(
            "select uid from sessions where id=$1 and expires>now() for update",
            session,
          )
        : null;
    let result;
    if (user) {
      ensure(
        r.headers.origin === origin && r.headers["x-basqo"] === "1",
        "Invalid origin",
        403,
      );
      const prior = await one(
        "select * from retries where uid=$1 and key=$2",
        user.uid,
        id.parse(key),
      );
      if (prior) {
        ensure(prior.path === path);
        result = prior.result;
      }
    }
    if (!result) {
      result = await run();
      if (user && !route.startsWith("auth"))
        await rows(
          "insert into retries values($1,$2,$3,$4)",
          user.uid,
          key,
          path,
          result,
        );
    }
    await c.query("commit");
    changes.forEach(signal);
    res.send(result);
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
});
app.use(express.static("dist", { index: false }));
app.get(
  /^\/(?:$|(?:services|categories|people|how-it-works|jobs|work|hire|me|join|verify|login|recover|account|saved|orders|inbox|notifications|documents|staff|install|safety|help|legal|pricing|privacy|accessibility)(?:\/[a-zA-Z0-9-]+){0,3}$)/,
  (_r, res) => res.sendFile(resolve("dist/index.html")),
);
app.use((_r, res) => res.status(404).send("Page not found"));
const errors: express.ErrorRequestHandler = (e, _r, res, _next) => {
  if (env.TEST_DB === "1" && !(e instanceof Failure || e instanceof z.ZodError))
    console.error(e.code, e.name, e.stack?.split("\n")[1]);
  const invalid = e instanceof z.ZodError;
  res
    .status(
      e instanceof Failure
        ? e.code
        : invalid
          ? 400
          : e.code === "23505"
            ? 409
            : 500,
    )
    .json({
      error:
        e instanceof Failure
          ? e.message
          : invalid
            ? "Check " + e.issues[0].path.join(".") + ": " + e.issues[0].message
            : e.code === "23505"
              ? "Already registered or submitted."
              : "Something went wrong. Please retry.",
    });
};
app.use(errors);
async function worker() {
  const expired = await pool.query(
    "update posts set status='expired' where status='open' and expires<=now() returning owner",
  );
  expired.rows.forEach((x) => signal(x.owner));
  await pool.query(
    "update offers set status='expired' where status='pending' and expires<=now()",
  );
  if (mail) {
    const task = (
      await pool.query(
        "update outbox set attempts=attempts+1,due=now()+interval '2 minutes' where id=(select id from outbox where attempts<5 and due<=now() for update skip locked limit 1) returning *",
      )
    ).rows[0];
    if (task) {
      await mail.sendMail({
        from: env.MAIL_FROM,
        to: task.email,
        subject: "Basqo account",
        text: task.payload,
      });
      await pool.query("delete from outbox where id=$1", [task.id]);
    }
    await pool.query("delete from outbox where attempts>=5 and due<now()");
  }
}
try {
  await pool.query("select id from accounts limit 1");
} catch (error) {
  const code = (error as { code?: string }).code;
  const message = error instanceof Error ? error.message : "";
  const category = /tenant or user not found/i.test(message)
    ? "Unknown pooler tenant"
    : /password authentication/i.test(message)
      ? "Database login rejected"
      : /timeout/i.test(message)
        ? "Database timeout"
        : "Database unavailable";
  console.error(category, code?.match(/^[A-Z0-9_]+$/)?.[0] || "");
  process.exit(1);
}
pool.on("error", () => console.error("PostgreSQL connection interrupted"));
setInterval(
  () => worker().catch(() => console.error("Background task failed")),
  5000,
);
app.listen(port, env.HOST || "0.0.0.0", () =>
  console.log("Basqo listening on", port),
);
