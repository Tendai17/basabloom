export const categories = [
  "Design",
  "Development",
  "Photography",
  "Marketing",
  "Video",
  "Writing",
  "Business",
  "Other",
];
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
export function tags(v) {
  return [
    ...new Set(
      str(v, 0, 250)
        .toLowerCase()
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ].slice(0, 12);
}
const aliases = {
  "logo design": "logo",
  logos: "logo",
  website: "web design",
  websites: "web design",
  js: "javascript",
  photos: "photography",
  photoshoots: "photography",
  copywriting: "copy",
  "video editing": "editing",
};
const key = (s) => aliases[s] || s;
export function fit(u, l) {
  if (
    !u.available ||
    !u.categories.includes(l.category) ||
    (!l.remote && u.city.toLowerCase() !== l.city.toLowerCase()) ||
    (l.remote && !u.remote)
  )
    return null;
  const hits = l.skills.filter((s) => u.skills.map(key).includes(key(s)));
  if (l.skills.length && !hits.length) return null;
  const nearby =
    !l.remote && l.area && l.area.toLowerCase() === u.area?.toLowerCase();
  return {
    nearby: !!nearby,
    score: Math.round(60 + (40 * hits.length) / (l.skills.length || 1)),
    reason: [
      l.category,
      l.remote ? "Remote" : nearby ? l.area : l.city,
      ...hits,
    ].join(" · "),
  };
}
export function quote(b) {
  return {
    price: number(b.price),
    deliveryTime: number(b.deliveryTime, 1, 365),
    revisionNumber: number(b.revisionNumber, 0, 20),
  };
}
