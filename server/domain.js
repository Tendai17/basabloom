import { key, limit, maxTag, extract } from "../shared/skills.js";
export { categories } from "../shared/skills.js";
export function check(ok, msg = "Invalid details", status = 400) {
  if (!ok) throw Object.assign(new Error(msg), { status });
}
export function str(v, min = 1, max = 120) {
  check(
    typeof v === "string" && v.trim().length >= min && v.trim().length <= max,
    "Enter between " + min + " and " + max + " characters",
  );
  return v.trim();
}
export function number(v, min = 1, max = 100000) {
  check(
    Number.isSafeInteger(+v) && +v >= min && +v <= max,
    "Enter a whole number between " + min + " and " + max,
  );
  return +v;
}
export function quote(b) {
  return {
    price: number(b.price),
    deliveryTime: number(b.deliveryTime, 1, 365),
    revisionNumber: number(b.revisionNumber, 0, 20),
  };
}
export function tags(v = "") {
  const items = Array.isArray(v) ? v : str(v, 0, 650).split(",");
  const out = [
    ...new Set(
      items
        .filter((x) => typeof x !== "string" || x.trim())
        .map((x) => key(str(x, 1, maxTag))),
    ),
  ];
  check(out.length <= limit, "Choose up to 12 skills");
  return out;
}
export const complete = (u, role) => !!u?.roles?.[role]?.completed;
export function requireRole(u, role) {
  check(complete(u, role), "Finish your " + role + " profile first.", 403);
}
export function available(u, now = Date.now()) {
  return !!(
    complete(u, "provider") &&
    !u.disabled &&
    u.available &&
    Date.parse(u.until) > now
  );
}
export const active = (l, now = Date.now()) =>
  !!(
    l &&
    l.open &&
    !l.hidden &&
    !l.awarded &&
    (!l.deadline || Date.parse(l.deadline) > now)
  );
export const allowed = (a, b) =>
  !!(
    a &&
    b &&
    !a.disabled &&
    !b.disabled &&
    !a.blocked?.includes(b._id) &&
    !b.blocked?.includes(a._id)
  );
export function conflict(l, orders) {
  if (!l.start) return false;
  const overlaps = (a, b) =>
    Date.parse(a.start) < Date.parse(b.start) + (b.duration || 60) * 60000;
  return orders.some(
    (o) =>
      o.start &&
      ["Active", "Revision", "Disputed"].includes(o.status) &&
      overlaps(o, l) &&
      overlaps(l, o),
  );
}
function facts(u, l, live) {
  const p = u.roles?.provider || {},
    mode = (live && u.liveMode) || p.mode || (u.remote ? "Both" : "On site");
  const areas = ((live && u.liveAreas) || p.areas || u.city || "")
    .split(",")
    .map(key);
  const place = l.remote
    ? mode !== "On site"
    : mode !== "Remote" &&
      (areas.includes(key(l.city)) ||
        (l.area && areas.includes(key(l.area)) && key(u.city) === key(l.city)));
  const skills = new Set(
    [...(u.skills || []), ...extract(p.services || "").skills].map(key),
  );
  const requested = [
    ...new Set([...(l.skills || []), ...(l.preferred || [])].map(key)),
  ];
  const hits = requested.filter((s) => skills.has(s));
  const category = u.categories?.includes(l.category);
  const fitTime =
    !p.earliest || !l.start || Date.parse(p.earliest) <= Date.parse(l.start);
  return { place: !!place, hits, requested, category, fitTime, p };
}
export function relevance(u, l, semantic = null) {
  const { place, hits, requested, category, fitTime, p } = facts(u, l, false);
  const reasons = [];
  let total = 0,
    sum = 0;
  function add(weight, score, reason) {
    total += weight;
    sum += weight * Number(score || 0);
    if (score && reason) reasons.push(reason);
  }
  if (requested.length || semantic != null) {
    const exact = hits.length / Math.max(1, requested.length);
    add(
      45,
      Math.max(exact, (semantic || 0) * 0.8),
      hits.length
        ? hits.length + " matching skill" + (hits.length === 1 ? "" : "s")
        : semantic > 0.5
          ? "Related work"
          : null,
    );
  }
  if (u.categories?.length) add(20, category, l.category);
  if (l.remote || l.city)
    add(
      15,
      place,
      l.remote
        ? "Remote"
        : "Works in " +
            (l.area && key(l.area) === key(u.area || "") ? l.area : l.city),
    );
  if (l.start && p.earliest) add(10, fitTime, "Start fits");
  if (p.rate && l.price) add(10, p.rate <= l.price, "Within rate");
  return {
    score: Math.round((100 * sum) / (total || 1)),
    reason: reasons.join(" · "),
    relevant: !!(hits.length || category),
    nearby: !!(!l.remote && l.area && key(l.area) === key(u.area || "")),
  };
}
export function quickGate(u, l, orders = [], now = Date.now()) {
  if (!active(l, now)) return "This job has closed";
  if (u._id === l.userID) return "Your own job";
  if (!complete(u, "provider")) return "Complete your provider profile";
  if (!available(u, now)) return "Go available to respond";
  const { place, hits, category, fitTime } = facts(u, l, true);
  if (!place) return "Outside your service areas or work mode";
  if (!hits.length && !category) return "Requires a relevant skill or category";
  if (!fitTime || conflict(l, orders))
    return "Time conflicts with your schedule";
  if (u.passed?.includes(l._id)) return "Passed";
  return null;
}
export function rank(a, b) {
  return (
    (b.match?.score || 0) - (a.match?.score || 0) ||
    b.createdAt.localeCompare(a.createdAt) ||
    a._id.localeCompare(b._id)
  );
}
