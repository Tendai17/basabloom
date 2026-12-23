// The public site stores each document separately. Only the document, never
// private notes, favourites or workspace status, is encoded in a share link.
export const root = "/basabloom/";
export const prefix = "basabloom.v1.";
export const types = {
  brief: "Project brief",
  service: "Service card",
  quote: "Quote",
  selection: "Quote selection",
};
export const stages = ["Open", "In progress", "Completed", "Archived"];
export const usd = (n) =>
  "US$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
export const today = () =>
  new Date(Date.now() + 7200000).toISOString().slice(0, 10);
export const path = (route, params = {}) => {
  const query = new URLSearchParams(params).toString();
  return root + (route ? route + "/" : "") + (query ? "?" + query : "");
};

const check = (ok) => {
  if (!ok)
    throw Error(
      "Some details are missing or invalid. Check the document and try again.",
    );
};
const validId = (id) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id);
function field(value, limit = 120) {
  check(
    typeof value === "string" &&
      value.trim().length > 0 &&
      value.length <= limit,
  );
  return value.trim();
}
function amount(value, max = 1000000, min = 1) {
  check(Number.isSafeInteger(value) && value >= min && value <= max);
  return value;
}
function terms(item) {
  return {
    price: amount(item.price),
    days: amount(item.days, 365),
    revisions: amount(item.revisions, 20, 0),
  };
}
export function validate(record) {
  check(
    record &&
      typeof record.type === "string" &&
      Object.hasOwn(types, record.type) &&
      validId(record.id),
  );
  const doc = {
    type: record.type,
    id: record.id,
    service: field(record.service),
    description: field(record.description, 3000),
  };
  if (record.project) doc.project = field(record.project, 90);
  if (record.ref) {
    check(validId(record.ref));
    doc.ref = record.ref;
  }
  if (doc.type === "brief") {
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(record.due) &&
        Number.isFinite(Date.parse(record.due)) &&
        typeof record.due === "string" &&
        new Date(record.due).toISOString().slice(0, 10) === record.due,
    );
    return {
      ...doc,
      location: field(record.location),
      due: record.due,
      budget: amount(record.budget),
    };
  }
  doc.provider = field(record.provider, 80);
  if (doc.type === "service") {
    check(
      Array.isArray(record.packages) &&
        record.packages.length >= 1 &&
        record.packages.length <= 3,
    );
    return {
      ...doc,
      location: field(record.location),
      packages: record.packages.map((p) => ({
        name: field(p.name, 50),
        scope: field(p.scope, 300),
        ...terms(p),
      })),
    };
  }
  if (doc.type === "selection") check(doc.ref);
  return { ...doc, ...terms(record) };
}
export function read(key, fallback = null) {
  try {
    return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function write(key, data) {
  try {
    if (data === null) localStorage.removeItem(prefix + key);
    else localStorage.setItem(prefix + key, JSON.stringify(data));
  } catch {
    throw Error(
      "Storage is unavailable. Allow site storage or free up space on this device.",
    );
  }
}
export function allRecords() {
  const result = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix + "doc.")) continue;
      try {
        const entry = read(key.slice(prefix.length));
        const doc = validate(entry.doc);
        if (key === prefix + "doc." + doc.id && stages.includes(entry.stage))
          result.push({ ...entry, doc });
      } catch {}
    }
  } catch {}
  return result.sort((a, b) => b.savedAt - a.savedAt);
}
export function saveRecord(value, source = "mine") {
  const doc = validate(value);
  const key = "doc." + doc.id;
  const previous = read(key);
  if (previous) {
    if (JSON.stringify(previous.doc) !== JSON.stringify(doc))
      throw Error("This document ID already belongs to a different record.");
    return previous;
  }
  const entry = { doc, source, stage: "Open", savedAt: Date.now() };
  write(key, entry);
  return entry;
}
export function linkFor(doc) {
  const bytes = new TextEncoder().encode(JSON.stringify(validate(doc)));
  const data = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return new URL(path("view") + "#v1." + data, location.origin).href;
}
export function decodeLink(hash) {
  check(hash.startsWith("#v1.") && hash.length < 45000);
  const str = atob(hash.slice(4).replaceAll("-", "+").replaceAll("_", "/"));
  return validate(
    JSON.parse(
      new TextDecoder().decode(Uint8Array.from(str, (c) => c.charCodeAt(0))),
    ),
  );
}
export const termsLabel = (p) =>
  usd(p.price) +
  " · " +
  p.days +
  " day" +
  (p.days === 1 ? "" : "s") +
  " · " +
  p.revisions +
  " revision" +
  (p.revisions === 1 ? "" : "s");
export function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
