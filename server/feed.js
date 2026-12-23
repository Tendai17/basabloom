import {
  allowed,
  active,
  rank,
  quickGate,
  complete,
  available,
} from "./domain.js";
import { schedule, match } from "./jobs.js";
import { Listing, User, Order } from "./models.js";
import { publicUser } from "./profiles.js";
export async function catalogue(me, q) {
  const id = me?._id,
    focus = q.focus,
    now = Date.now(),
    page = Math.min(100000, Math.max(1, parseInt(q.page) || 1));
  const users = new Map(
    (await User.list())
      .filter((u) => !u.disabled && (!me || allowed(u, me)))
      .map((u) => [u._id, u]),
  );
  const busy = me ? await schedule(id) : [];
  const listings = (
    await Listing.list(
      "coalesce(CAST(doc->>'hidden' AS TEXT),'false') NOT IN ('1','true') ORDER BY rowid DESC",
    )
  ).filter((l) => users.has(l.userID) && (l.userID === id || active(l)));
  for (const l of listings) {
    if (l.kind !== "request" || !me) continue;
    if (l.userID !== id) {
      l.restriction = l.urgent ? quickGate(me, l, busy) : null;
      l.match = l.restriction ? null : match(me, l);
    } else if (l.urgent && active(l)) {
      const hits = [];
      for (const u of users.values()) {
        if (quickGate(u, l)) continue;
        if (!quickGate(u, l, await schedule(u._id)))
          hits.push({ _id: u._id, match: match(u, l), createdAt: u.createdAt });
      }
      l.matches = hits
        .sort(rank)
        .slice(0, 12)
        .map((u) => u._id);
    }
  }
  const search = (fields, query) =>
    String(query || "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((t) => fields.flat().join(" ").toLowerCase().includes(t));
  let providers = [...users.values()].filter(
    (u) =>
      complete(u, "provider") ||
      u.categories?.length ||
      listings.some((l) => l.userID === u._id && l.kind === "service"),
  );
  let feed = listings.filter((l) => {
    const u = users.get(l.userID);
    return (
      active(l) &&
      (!q.feed || l.kind === q.feed) &&
      (!q.tab ||
        (l.userID !== id &&
          (q.tab === "quick"
            ? l.urgent && !me?.passed?.includes(l._id)
            : !l.urgent))) &&
      (!q.matches || !!l.match) &&
      (!q.saved || me?.saved.includes(l._id)) &&
      (!q.cat || q.cat === l.category) &&
      (!q.price || l.price <= Number(q.price)) &&
      (!q.days || l.packages.some((p) => p.deliveryTime <= +q.days)) &&
      (!q.available || available(u)) &&
      (!q.mode || (q.mode === "remote") === l.remote) &&
      search([l.city, l.area], q.city) &&
      search(
        [l.title, l.description, l.category, l.skills, l.preferred, u.username],
        q.q,
      )
    );
  });
  if (q.sort === "fit" || q.tab === "you") feed.sort(rank);
  if (q.sort === "price") feed.sort((a, b) => a.price - b.price);
  if (q.feed === "providers")
    providers = providers.filter((u) => {
      const gigs = listings.filter(
        (l) => l.userID === u._id && l.kind === "service" && active(l),
      );
      return (
        (!q.cat || u.categories.includes(q.cat)) &&
        (!q.available || available(u)) &&
        (!q.mode ||
          (q.mode === "remote"
            ? u.remote
            : u.roles?.provider?.mode !== "Remote")) &&
        ((!q.price && !q.days) ||
          gigs.some((g) =>
            g.packages.some(
              (p) =>
                (!q.price || p.price <= +q.price) &&
                (!q.days || p.deliveryTime <= +q.days),
            ),
          ) ||
          (!q.days && u.roles?.provider?.rate <= +q.price)) &&
        search([u.city, u.area, u.roles?.provider?.areas], q.city) &&
        search(
          [
            u.username,
            u.description,
            u.skills,
            u.categories,
            u.roles?.provider?.services,
          ],
          q.q,
        )
      );
    });
  const slice = (items) => items.slice((page - 1) * 12, page * 12);
  const shown =
    q.feed === "providers" ? [] : q.feed ? slice(feed) : feed.slice(0, 60);
  const directory =
    q.feed === "providers" ? slice(providers) : providers.slice(0, 12);
  const related = listings.filter(
    (l) =>
      l.userID === id ||
      l._id === focus ||
      l.userID === focus ||
      me?.saved.includes(l._id),
  );
  const items = [...new Set([...shown, ...related])];
  const ids = new Set([
    id,
    focus,
    ...directory.map((u) => u._id),
    ...items.flatMap((l) => [l.userID, ...(l.matches || [])]),
  ]);
  function project(data) {
    for (const o of data.orders || []) {
      ids.add(o.sellerID);
      ids.add(o.buyerID);
    }
    for (const m of data.messages || []) {
      ids.add(m.userID);
      ids.add(m.to);
    }
    return [...ids]
      .filter((k) => users.has(k))
      .map((k) => publicUser(users.get(k)));
  }
  return {
    project,
    output: {
      listings: items,
      feed: shown.map((l) => l._id),
      providers: directory.map((u) => u._id),
      total: q.feed === "providers" ? providers.length : feed.length,
      serverTime: now,
    },
  };
}
