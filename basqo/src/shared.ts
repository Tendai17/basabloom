export const brand = {
  name: "Basqo",
  line: "Find help. Find work.",
  currency: "USD",
  zone: "Africa/Harare",
  locale: "en-ZW",
};
export const categories = [
  "Photography",
  "Design",
  "Home repairs",
  "Web & tech",
  "Writing",
  "Tutoring",
  "Cleaning",
  "Events",
  "Business support",
];
export type Profile = {
  name: string;
  area: string;
  mode: string;
  category: string;
  skills: string;
  bio: string;
  rate: number;
  languages: string;
  schedule: string;
  portfolio: string;
};
export type Terms = {
  title: string;
  scope: string;
  category: string;
  area: string;
  mode: string;
  skills: string;
  delivery: string;
  start: string;
  duration: number;
  flexibility: string;
  cents: number;
  revisions: number;
  exclusions: string;
  packages?: { title: string; cents: number; scope: string }[];
  proposal?: string;
  eta?: string;
};
export type Post = {
  id: string;
  owner: string;
  kind: string;
  terms: Terms;
  status: string;
  name: string;
  expires: string;
  version: number;
  responses: number;
  target: string;
  created: string;
};
export type Order = {
  id: string;
  post: string;
  buyer: string;
  provider: string;
  terms: Terms;
  status: string;
  payment: string;
  revisions: number;
  cancel_by: string;
  created: string;
};
export type Offer = {
  id: string;
  post: string;
  provider: string;
  name: string;
  scope: string;
  delivery: string;
  eta: string;
  cents: number;
  status: string;
  expires: string;
};
export const money = (n: number) => "USD " + (n / 100).toFixed(2);
export const date = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: brand.zone,
    dateStyle: "medium",
    timeStyle: "short",
  }) + " CAT";
export function match(t: Terms, p: Profile, available = false) {
  const words = (v: string) =>
    v
      .toLowerCase()
      .split(/[,;]+/)
      .map((x) => x.trim())
      .filter(Boolean);
  const skills = words(t.skills).some((x) => words(p.skills).includes(x)),
    category = t.category === p.category;
  const area =
    (p.mode === "Both" || p.mode === t.mode) &&
    (t.mode === "Remote" ||
      words(p.area).includes(t.area.toLowerCase().trim()));
  const signals: [string, number, boolean][] = [
    ["Category", 20, category],
    ["Location", 15, area],
    ["Rate", 10, p.rate <= t.cents],
  ];
  if (t.skills) signals.push(["Skills", 45, skills]);
  if (t.start) signals.push(["Available now", 10, available]);
  const yes = signals.filter((s) => s[2]),
    sum = (a: typeof signals) => a.reduce((n, s) => n + s[1], 0);
  return {
    score: Math.round((100 * sum(yes)) / sum(signals)),
    reasons: yes.map((s) => s[0]),
    eligible: area && (skills || category) && available,
  };
}
export function transition(
  status: string,
  action: string,
  buyer: boolean,
  left: number,
) {
  if (!buyer) {
    if (status === "agreed" && action === "start") return "active";
    if (
      action === "deliver" &&
      ["active", "revision requested"].includes(status)
    )
      return status === "active" ? "delivered" : "redelivered";
  } else if (["delivered", "redelivered"].includes(status)) {
    if (action === "approve") return "completed";
    if (action === "revise" && left > 0) return "revision requested";
  }
  return null;
}
