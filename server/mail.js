import nodemailer from "nodemailer";
import { randomBytes, createHash } from "node:crypto";
import { User, db, transaction } from "./models.js";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { check, str } from "./domain.js";
const e = process.env;
const transport =
  e.SMTP_HOST && e.SMTP_USER && e.SMTP_PASS && e.MAIL_FROM && e.ORIGIN
    ? nodemailer.createTransport({
        host: e.SMTP_HOST,
        port: Number(e.SMTP_PORT || 587),
        secure: e.SMTP_PORT === "465",
        requireTLS: true,
        auth: { user: e.SMTP_USER, pass: e.SMTP_PASS },
        disableFileAccess: true,
        disableUrlAccess: true,
        connectionTimeout: 12000,
      })
    : null;
export const mailReady = !!transport;
const digest = (s) => createHash("sha256").update(s).digest("hex");
function mail(to, subject, text) {
  return transport.sendMail({
    from: e.MAIL_FROM,
    to: { address: to },
    subject,
    text,
  });
}
async function issue(user, type) {
  const raw = randomBytes(32).toString("hex");
  await db.run(
    `INSERT INTO basabloom.tokens VALUES(?,?,?,?) ON CONFLICT("user",type) DO UPDATE SET digest=excluded.digest, expires=excluded.expires`,
    user._id,
    type,
    digest(raw),
    Date.now() + 1800000,
  );
  const title =
    type === "verify" ? "Confirm your email" : "Reset your password";
  try {
    await mail(
      user.email,
      title + " • BasaBloom",
      title +
        " using the following private link within 30 minutes.\n\n" +
        e.ORIGIN +
        "/access/" +
        type +
        "#" +
        raw +
        "\n\nIgnore this email if you did not request it.",
    );
  } catch {
    await db.run(`DELETE FROM basabloom.tokens WHERE digest=?`, digest(raw));
    throw Error("Mail unavailable");
  }
}
export async function sendAlert(id) {
  if (!transport) return;
  const u = await User.get(id);
  if (u?.emailConfirmed && u.emailAlerts && !u.disabled)
    await mail(
      u.email,
      "New BasaBloom activity",
      "Check your updates at " +
        e.ORIGIN +
        "/alerts\nManage your notification preferences at " +
        e.ORIGIN +
        "/profile",
    );
}
export function registerMail(api) {
  const limit = rateLimit({ windowMs: 900000, limit: 12 });
  api.post("/mail", limit, async ({ me, body: b }, res) => {
    check(mailReady, "Email service is not configured", 503);
    if (b.type === "verify") {
      check(me && !me.emailConfirmed, "Sign into an unverified account");
      await issue(me, "verify");
    } else {
      const [user] = await User.list(
        "doc->>'email'=?",
        str(b.email, 5, 180).toLowerCase(),
      );
      if (user && !user.disabled)
        issue(user, "reset").catch(() =>
          console.error("Reset mail could not be delivered"),
        );
    }
    res.json({});
  });
  api.post("/access", limit, async ({ body: b }, res) => {
    check(["verify", "reset"].includes(b.type));
    if (b.type === "reset")
      check(
        typeof b.password === "string" &&
          b.password.length >= 10 &&
          Buffer.byteLength(b.password) <= 72,
        "Use a 10–72 byte password",
      );
    const key = digest(str(b.token, 64, 64));
    const password =
      b.type === "reset" ? await bcrypt.hash(b.password, 12) : null;
    await transaction(async () => {
      const token = await db.get(
        `DELETE FROM basabloom.tokens WHERE digest=? AND type=? AND expires>? RETURNING "user"`,
        key,
        b.type,
        Date.now(),
      );
      check(token, "Link invalid or expired. Request another email.");
      const user = await User.get(token.user);
      user.emailConfirmed = true;
      if (password) {
        user.password = password;
        await db.run(`DELETE FROM basabloom.sessions WHERE "user"=?`, user._id);
        await db.run(`DELETE FROM basabloom.devices WHERE "user"=?`, user._id);
      }
      await User.save(user);
    });
    res.json({});
  });
}
