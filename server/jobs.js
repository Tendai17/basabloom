import {
  Listing,
  Order,
  User,
  Notice,
  transaction,
  afterCommit,
} from "./models.js";
import {
  active,
  allowed,
  complete,
  quickGate,
  relevance,
  number,
  str,
  check,
  tags,
} from "./domain.js";
import { similarity } from "./assist.js";
export function dateTime(value) {
  check(
    typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value),
    "Choose a Harare date and time",
  );
  const date = new Date(value + ":00+02:00");
  check(
    date > Date.now() &&
      new Date(+date + 7200000).toISOString().slice(0, 16) === value,
    "Choose a valid future date",
  );
  return date.toISOString();
}
export function jobTerms(b) {
  const urgent = b.urgent === true,
    price = number(b.price);
  const start = b.start ? dateTime(b.start) : undefined;
  if (urgent) check(start, "Choose the Quick Job start");
  const deadline = urgent
    ? b.expiry
      ? dateTime(b.expiry)
      : start
    : dateTime(b.deadline + "T23:59");
  check(!urgent || deadline <= start, "Close offers before the start");
  const end = urgent && b.end ? dateTime(b.end) : start;
  check(!end || end >= start, "Check the start window");
  return {
    urgent,
    price,
    minPrice: b.minPrice ? number(b.minPrice, 1, price) : undefined,
    start,
    end,
    deadline,
    duration: urgent ? number(b.duration || 60, 5, 1440) : undefined,
    area: b.remote ? "" : str(b.area, 2, 60),
    preferred: tags(b.preferred || ""),
    experience: str(b.experience || "", 0, 100),
  };
}
export const schedule = (id) =>
  Order.list(
    "doc->>'sellerID'=? AND doc->>'status' IN ('Active','Revision','Disputed')",
    id,
  );
export const match = (u, l) => relevance(u, l, similarity(u, l));
export function jobEvents(notify, broadcast) {
  async function alert(u, l, owner) {
    if (
      !complete(u, "provider") ||
      !active(l) ||
      !allowed(u, owner) ||
      u._id === l.userID ||
      u.passed?.includes(l._id)
    )
      return;
    const p = u.roles.provider;
    const m = match(u, l);
    if (l.urgent) {
      if (!p.quick || quickGate(u, l, await schedule(u._id))) return;
    } else if (!m.relevant || p.frequency === "Off") return;
    const version = l.version || 1;
    const key =
      !l.urgent && p.frequency === "Daily"
        ? "daily-" + new Date(Date.now() + 7200000).toISOString().slice(0, 10)
        : "match-" + l._id + "-" + version;
    await notify(
      u._id,
      (l.urgent ? "Quick Job" : "New brief") +
        " • " +
        l.title +
        " — " +
        m.reason,
      "/item/" + l._id,
      l.urgent ? "quick" : "brief",
      key,
    );
  }
  async function publish(l, owner) {
    if (l.kind === "request" && active(l)) {
      const people = await User.list("doc->'roles'->'provider' IS NOT NULL");
      const candidates = people
        .map((u) => ({ u, score: match(u, l).score }))
        .sort((a, b) => b.score - a.score || a.u._id.localeCompare(b.u._id));
      for (const { u } of candidates) await alert(u, l, owner);
    }
    afterCommit(broadcast);
  }
  async function refresh(u) {
    for (const item of await Listing.list(
      "doc->>'kind'='request' AND doc->>'deadline'>? AND CAST(doc->>'urgent' AS TEXT) IN ('1','true')",
      new Date().toISOString(),
    )) {
      await transaction(async () => {
        const l = await Listing.get(item._id, true);
        if (active(l))
          await alert(await User.get(u._id), l, await User.get(l.userID));
      });
    }
    afterCommit(broadcast);
  }
  async function retire(l, reason, except) {
    for (const o of await Order.list(
      "doc->>'gigID'=? AND doc->>'status'='Pending'",
      l._id,
    )) {
      if (o._id === except) continue;
      o.status = except ? "Declined" : "Cancelled";
      o.history.push({
        _id: crypto.randomUUID(),
        action: reason,
        at: new Date(),
        by: l.userID,
      });
      await Order.save(o);
      await notify(
        o.sellerID,
        reason + " • " + o.title,
        "/order/" + o._id,
        except ? "decline" : "closed",
      );
    }
  }
  async function sweep() {
    for (const item of await Listing.list(
      "doc->>'kind'='request' AND doc->>'deadline'<=? AND CAST(doc->>'open' AS TEXT) IN ('1','true')",
      new Date().toISOString(),
    )) {
      await transaction(async () => {
        const l = await Listing.get(item._id, true);
        if (!l.open || l.awarded || Date.parse(l.deadline) > Date.now()) return;
        l.open = false;
        l.expired = true;
        await Listing.save(l);
        await retire(l, "Offer window expired");
        await notify(
          l.userID,
          "Expired • " + l.title,
          "/item/" + l._id,
          "expiry",
        );
        afterCommit(broadcast);
      });
    }
  }
  return { publish, refresh, retire, sweep };
}
