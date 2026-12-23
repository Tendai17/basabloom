import React, { useEffect, useState } from "react";
import { Link as L, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  CheckCircle2,
  Clock,
  Heart,
  MessageCircle,
  Search,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import {
  useApp,
  Cards,
  F,
  Form,
  fields,
  pic,
  Rating,
  read,
  Terms,
  Upload,
  open,
  money,
  time,
} from "./ui.jsx";
import { Gate } from "./Onboarding.jsx";
const links = {
  provider: [
    ["/find", "Find Work"],
    ["/requests?tab=quick", "Quick Jobs"],
    ["/services", "My Services"],
    ["/proposals", "Proposals"],
  ],
  client: [
    ["/browse", "Discover Services"],
    ["/providers", "Find Providers"],
    ["/post/request", "Post a Job"],
    ["/jobs", "My Jobs"],
    ["/live", "Live Matches"],
  ],
};
function remainingTime(seconds) {
  if (seconds >= 3600)
    return (
      Math.floor(seconds / 3600) +
      "h " +
      Math.floor((seconds % 3600) / 60) +
      "m"
    );
  return Math.floor(seconds / 60) + "m " + (seconds % 60) + "s";
}
export function PortalLinks({ full = false }) {
  const { me, unread, loc, portal } = useApp();
  const role = portal || "client";
  const list = full
    ? [
        ...links[role],
        ["/work", "Orders"],
        ["/messages", "Inbox"],
        ["/alerts", "Alerts"],
        ["/profile", "Profile"],
        ["/payments", "Payments"],
        ["/help", "Help & safety"],
      ]
    : [
        ...(role === "client"
          ? [["/hire", "Hire"], ...links.client.slice(1, 3)]
          : links.provider.slice(0, 3)),
        ["/work", "Orders"],
        ["/messages", "Inbox"],
        ["/alerts", "Alerts"],
        ["/more", "More"],
      ];
  return list.map(([url, title]) => (
    <L
      key={url}
      to={url}
      aria-label={title}
      aria-current={loc.pathname === url ? "page" : undefined}
    >
      {title === "Alerts" ? (
        <>
          <Bell size={18} />
          {full ? "Alerts" : ""}
          {unread > 0 && <b className="dot">{unread}</b>}
        </>
      ) : (
        title
      )}
    </L>
  ));
}
export function Switch() {
  const { me, run } = useApp(),
    pro = me.portal === "provider",
    role = pro ? "client" : "provider",
    ready = me.roles?.[role];
  return (
    <button
      onClick={() =>
        run(
          "portal",
          { role },
          ready ? (pro ? "/hire" : "/find") : "/onboard/" + role,
          "",
        )
      }
    >
      {ready
        ? pro
          ? "Switch to hiring"
          : "Switch to Find Work"
        : pro
          ? "Also hire"
          : "Also offer services"}{" "}
      <ArrowRight size={15} />
    </button>
  );
}
export function More() {
  const { me } = useApp();
  return (
    <section className="narrow">
      <div className="eyebrow">{(me.portal || "My").toUpperCase()} PORTAL</div>
      <h1>{me.username}</h1>
      <Switch />
      <div className="moreGrid">
        <PortalLinks full />
      </div>
    </section>
  );
}
function useClock() {
  const { serverTime } = useApp();
  const [clock, set] = useState(serverTime || Date.now());
  useEffect(() => {
    const offset = (serverTime || Date.now()) - Date.now();
    set(Date.now() + offset);
    const t = setInterval(() => set(Date.now() + offset), 1000);
    return () => clearInterval(t);
  }, [serverTime]);
  return clock;
}
export function Presence() {
  const { me, run } = useApp(),
    p = me.roles?.provider,
    clock = useClock(),
    on = me.available && Date.parse(me.until) > clock;
  if (!p) return null;
  const mode = (p.mode === "Both" && me.liveMode) || p.mode,
    areas = me.liveAreas || p.areas;
  return (
    <div className="presence">
      <div className="split">
        <b>
          {on
            ? "Available until " + time(me.until)
            : me.paused
              ? "Availability paused"
              : "Live availability off"}
        </b>
        <div className="row">
          {on ? (
            <>
              <button
                onClick={() =>
                  run("availability", {
                    available: true,
                    mode,
                    areas,
                    minutes: Math.min(
                      480,
                      Math.ceil((Date.parse(me.until) - clock) / 60000) + 30,
                    ),
                  })
                }
              >
                Extend 30 min
              </button>
              <button
                onClick={() =>
                  run("availability", { available: false, pause: true })
                }
              >
                Pause
              </button>
            </>
          ) : (
            <button
              onClick={() =>
                run("availability", {
                  available: true,
                  minutes: 60,
                  mode,
                  areas,
                })
              }
            >
              Go available · 1 hour
            </button>
          )}
          {(on || me.paused) && (
            <button onClick={() => run("availability", { available: false })}>
              Go offline
            </button>
          )}
        </div>
      </div>
      <details>
        <summary>Available now · set area and session</summary>
        <Form
          button="Start session"
          submit={(b) => run("availability", { ...b, available: true })}
        >
          <div className="trio">
            <F n="areas" t="Towns or areas" v={areas || me.city} />
            <F
              n="mode"
              t="Work mode"
              options={
                p.mode === "Both" ? ["Both", "Remote", "On site"] : [p.mode]
              }
              v={mode}
            />
            <F n="minutes" type="number" min={5} max={480} t="Minutes" v={60} />
          </div>
        </Form>
      </details>
    </div>
  );
}
export function Portal() {
  const { me, loc, orders, listings, run, who } = useApp(),
    pro = loc.pathname === "/find",
    role = pro ? "provider" : "client";
  const incoming = orders.filter(
    (o) =>
      o.status === "Pending" &&
      (pro
        ? o.sellerID === me._id && o.kind === "service" && !o.custom
        : o.buyerID === me._id && (o.kind === "request" || o.custom)),
  );
  const active = orders.filter(
    (o) =>
      ["Active", "Revision", "Delivered"].includes(o.status) &&
      (pro ? o.sellerID : o.buyerID) === me._id,
  );
  useEffect(() => {
    if (me.roles?.[role] && me.portal !== role)
      run("portal", { role }, null, "");
  }, [role]);
  if (!me.roles?.[role]) return <Gate role={role} />;
  const jobs = listings.filter(
    (l) => l.userID === me._id && l.kind === "request" && open(l),
  );
  return (
    <section className="portal">
      <div className="welcome">
        <div className="split">
          <div className="eyebrow">
            <span />
            {pro ? "PROVIDER" : "CLIENT"} PORTAL
          </div>
          <Switch />
        </div>
        <h1>{pro ? "Find work" : "Hire for your project"}</h1>
        <p>
          {pro
            ? "Browse any brief, or go available for time-sensitive jobs."
            : "Compare packages, request proposals or find someone for a specific time."}
        </p>
        <div className="row">
          {(pro
            ? [
                ["/requests?tab=all", "Browse jobs"],
                ["/post/service", "Publish a service"],
                ["/proposals", "My proposals"],
              ]
            : [
                ["/browse", "Browse services"],
                ["/post/request", "Post a job"],
                ["/post/urgent", "Find someone now"],
              ]
          ).map(([url, t], i) => (
            <L key={url} to={url} className={i ? "outline" : "btn"}>
              {t}
              <ArrowRight size={15} />
            </L>
          ))}
        </div>
      </div>
      {pro && <Presence />}
      <div className="metrics">
        {[
          [
            pro ? "Order requests" : "Incoming offers",
            incoming.length,
            "/work",
          ],
          ["In progress", active.length, "/work"],
          [
            pro ? "Proposals" : "Open jobs",
            pro
              ? orders.filter(
                  (o) =>
                    o.kind === "request" &&
                    o.sellerID === me._id &&
                    o.status === "Pending",
                ).length
              : jobs.length,
            pro ? "/proposals" : "/jobs",
          ],
        ].map(([t, n, url]) => (
          <L to={url} key={t}>
            <b>{n}</b>
            {t}
          </L>
        ))}
      </div>
      {[...incoming, ...active].slice(0, 5).map((o) => (
        <L
          key={o._id}
          className="line"
          to={
            o.kind === "request" && o.status === "Pending"
              ? "/item/" + o.gigID
              : "/order/" + o._id
          }
        >
          <div>
            {o.title}
            <br />
            <small>
              {who(pro ? o.buyerID : o.sellerID).username} · {o.status}
            </small>
          </div>
          {money(o.price)}
          <ArrowRight size={18} />
        </L>
      ))}
      {pro ? (
        <Directory requests embedded />
      ) : (
        <>
          <div className="split">
            <h2>My jobs</h2>
            <L to="/live">
              Live matches <Zap size={16} />
            </L>
          </div>
          {jobs.length ? (
            <Cards list={jobs} />
          ) : (
            <div className="empty">
              Your open jobs and incoming offers will appear here.{" "}
              <L to="/providers">Find providers →</L>
            </div>
          )}
        </>
      )}
    </section>
  );
}
export function Directory({
  requests = false,
  people = false,
  embedded = false,
}) {
  const {
    me,
    loc,
    categories,
    listings,
    feed,
    total,
    providers,
    who,
    time: offline,
    run,
  } = useApp();
  const [q, set] = useSearchParams(),
    get = (n) => q.get(n) || "",
    tab = get("tab") || "you",
    page = Number(get("page") || 1);
  const update = (x) => {
    const n = new URLSearchParams(q);
    n.delete("page");
    for (const [k, v] of Object.entries(x)) v ? n.set(k, v) : n.delete(k);
    set(n);
  };
  const list = offline
    ? listings.filter(
        (l) =>
          (requests ? l.kind === "request" : l.kind === "service") &&
          l.title.toLowerCase().includes(get("q").toLowerCase()),
      )
    : (feed || [])
        .map((id) => listings.find((l) => l._id === id))
        .filter(Boolean);
  return (
    <div className="directory">
      {!embedded && (
        <>
          <div className="eyebrow">
            <span />
            {requests ? "PROVIDER" : "CLIENT"} PORTAL
          </div>
          <h1>
            {requests
              ? "Find work"
              : people
                ? "Find providers"
                : "Discover services"}
          </h1>
          {requests && me && <Presence />}
        </>
      )}
      {requests && (
        <div className="row tabstrip">
          {[
            ["you", "For You"],
            ["all", "All Jobs"],
            ["quick", "Quick Jobs"],
          ].map(([k, t]) => (
            <button
              key={k}
              aria-pressed={tab === k}
              onClick={() => set({ tab: k })}
              className={"chip " + (tab === k ? "active" : "")}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {requests && tab === "quick" && (
        <label>
          <input
            type="checkbox"
            checked={!!get("matches")}
            onChange={(e) => update({ matches: e.target.checked ? "1" : "" })}
          />{" "}
          Matches me
        </label>
      )}
      {requests && tab === "you" && (
        <p>
          {list.some((l) => l.match?.relevant)
            ? "Ranked by skills, category, location, timing and budget."
            : "Few direct matches. Explore other open projects below."}
        </p>
      )}
      <form
        className="feedFilters"
        onSubmit={(e) => {
          e.preventDefault();
          update(fields(e.currentTarget));
        }}
      >
        <div className="search">
          <Search size={18} />
          <input
            name="q"
            aria-label="Search"
            placeholder="Service, skill or keyword"
            defaultValue={get("q")}
          />
          <button className="btn">Search</button>
        </div>
        <details
          open={
            !![
              "cat",
              "price",
              "days",
              "mode",
              "city",
              "available",
              "saved",
              "sort",
            ].some(get)
          }
        >
          <summary>
            <SlidersHorizontal size={16} /> Filters
          </summary>
          <div className="trio">
            <label>
              Category
              <select name="cat" defaultValue={get("cat")}>
                <option value="">Any category</option>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Work mode
              <select name="mode" defaultValue={get("mode")}>
                <option value="">Any</option>
                <option value="remote">Remote</option>
                <option value="site">On site</option>
              </select>
            </label>
            <F n="city" t="Town or suburb" optional v={get("city")} />
            <F
              n="price"
              t="Maximum USD"
              optional
              type="number"
              min={1}
              v={get("price")}
            />
            {!requests && (
              <>
                <F
                  n="days"
                  t="Maximum days"
                  type="number"
                  min={1}
                  optional
                  v={get("days")}
                />
                <label>
                  <input
                    name="available"
                    type="checkbox"
                    defaultChecked={!!get("available")}
                  />
                  Available now
                </label>
              </>
            )}
            {!people && (
              <>
                <label>
                  Sort
                  <select name="sort" defaultValue={get("sort")}>
                    <option value="">
                      {requests && tab === "you" ? "Recommended" : "Newest"}
                    </option>
                    {requests && <option value="fit">Best fit</option>}
                    <option value="price">Lowest price</option>
                  </select>
                </label>
                <label>
                  <input
                    name="saved"
                    type="checkbox"
                    defaultChecked={!!get("saved")}
                  />
                  Saved only
                </label>
              </>
            )}
          </div>
          <button className="btn">Apply filters</button>
        </details>
        <button type="button" onClick={() => set(requests ? { tab } : {})}>
          Reset
        </button>
      </form>
      {people ? (
        <div className="cards">
          {providers?.map((id) => {
            const u = who(id);
            return (
              <div key={id} className="panel">
                {u.image ? (
                  <img src={pic(u.image)} className="avatar big" alt="" />
                ) : (
                  <b className="avatar big">{u.username[0]}</b>
                )}
                <h3>
                  <L to={"/person/" + id}>{u.username}</L>
                </h3>
                <Rating id={id} />
                <p>
                  {u.title} · {u.city}
                </p>
                {u.skills.join(" · ")}
                <p>
                  {u.available ? "Available now" : "Contact for availability"}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <Cards list={list} />
      )}
      {!offline && !total && (
        <div className="empty">
          No results here yet.{" "}
          <button onClick={() => set(requests ? { tab: "all" } : {})}>
            Show all
          </button>
        </div>
      )}
      {total > 12 && (
        <div className="row">
          <button
            disabled={page === 1}
            onClick={() => update({ page: page - 1 })}
          >
            Previous
          </button>
          {page} / {Math.ceil(total / 12)}
          <button
            disabled={page * 12 >= total}
            onClick={() => update({ page: page + 1 })}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
export function Live() {
  const { me, listings, orders, loc } = useApp();
  const mode = loc.pathname.slice(1);
  const title = {
    services: "My services",
    proposals: "Proposals",
    jobs: "My jobs",
    live: "Live matches",
  }[mode];
  const list = listings.filter(
    (l) =>
      l.userID === me._id &&
      (mode === "services"
        ? l.kind === "service"
        : l.kind === "request" && (mode !== "live" || l.urgent)),
  );
  const bids = orders.filter(
    (o) => o.kind === "request" && o.sellerID === me._id,
  );
  return (
    <section>
      <div className="split">
        <h1>{title}</h1>
        <L
          className="btn"
          to={
            mode === "services"
              ? "/post/service"
              : mode === "proposals"
                ? "/requests"
                : mode === "live"
                  ? "/post/urgent"
                  : "/post/request"
          }
        >
          {mode === "proposals"
            ? "Browse jobs"
            : mode === "services"
              ? "Publish a service"
              : mode === "live"
                ? "Find someone now"
                : "Post a job"}
        </L>
      </div>
      {mode === "proposals" ? (
        bids.length ? (
          bids.map((o) => (
            <L className="line" to={"/order/" + o._id} key={o._id}>
              <div>
                {o.title}
                <br />
                <small>
                  {o.status === "Pending"
                    ? "Response sent · Waiting for client"
                    : o.status}
                </small>
              </div>
              {money(o.price)} →
            </L>
          ))
        ) : (
          <div className="empty">No proposals yet.</div>
        )
      ) : !list.length ? (
        <div className="empty">You haven’t posted here yet.</div>
      ) : mode === "live" ? (
        list.map((l) => (
          <div className="panel liveboard" key={l._id}>
            <L to={"/item/" + l._id}>{l.title} →</L>
            <Offers listing={l} />
          </div>
        ))
      ) : (
        <Cards list={list} />
      )}
    </section>
  );
}
export function Offers({ listing: l }) {
  const { orders, who, run, online, connected } = useApp(),
    now = useClock(),
    [sort, set] = useState("price");
  const bids = orders
    .filter(
      (o) =>
        o.gigID === l._id && (o.status === "Pending" || o._id === l.awarded),
    )
    .sort(
      (a, b) =>
        Number(!!b.shortlisted) - Number(!!a.shortlisted) || a[sort] - b[sort],
    );
  const left = Math.max(0, Math.floor((Date.parse(l.deadline) - now) / 1000)),
    active = l.open && left > 0 && !l.awarded;
  const selected = bids.find((o) => o._id === l.awarded);
  const stage = l.awarded ? 4 : !active ? -1 : bids.length ? 2 : 1;
  return (
    <div className="offers">
      {l.urgent && (
        <div className="radar">
          <div className="row">
            {stage === 1 && (
              <div className="pulse">
                <img src="/flower.svg" width="42" alt="" />
              </div>
            )}
            {stage === 4 && <CheckCircle2 />}
            <div>
              <strong>
                {stage === 4
                  ? selected?.status === "Active"
                    ? "Hired"
                    : selected?.status || "Hired"
                  : stage === 2
                    ? "Responses received"
                    : stage === 1
                      ? "Searching for providers"
                      : left
                        ? "Closed"
                        : "Offer window expired"}
              </strong>
              <div>
                {money(l.price)} · {l.remote ? "Remote" : l.area || l.city}
              </div>
              {active && (
                <small>
                  {remainingTime(left)} left ·{" "}
                  {!online ? "Offline" : connected ? "Live" : "Reconnecting"}
                </small>
              )}
            </div>
          </div>
          <div className="timeline">
            {[
              "Published",
              "Searching",
              "Responses",
              "Hired",
              selected && selected.status !== "Active"
                ? selected.status
                : "In progress",
            ].map((t, i) => (
              <span key={t} className={i <= stage ? "done" : ""}>
                {t}
              </span>
            ))}
          </div>
        </div>
      )}
      {!l.awarded && (
        <div className="row jobTools">
          <L to={"/edit/" + l._id}>
            {active ? "Edit budget, area or time" : "Repost"}
          </L>
          <L to={"/edit/" + l._id + (l.urgent ? "?standard=1" : "?quick=1")}>
            {l.urgent ? "Switch to Standard" : "Offer as Quick Job"}
          </L>
          {active && (
            <button
              onClick={() =>
                confirm("Cancel this job and all pending offers?") &&
                run("listing/" + l._id + "/toggle", { close: true })
              }
            >
              Cancel job
            </button>
          )}
        </div>
      )}
      <div className="split">
        <h2 aria-live="polite">
          {selected ? "Selected offer" : "Compare offers · " + bids.length}
        </h2>
        {bids.length > 1 && (
          <select
            aria-label="Sort offers"
            value={sort}
            onChange={(e) => set(e.target.value)}
          >
            <option value="price">Lowest price</option>
            <option value="deliveryTime">Fastest delivery</option>
          </select>
        )}
      </div>
      {!bids.length && (
        <p>
          {active
            ? "No responses yet. You can adjust your budget or invite a provider."
            : "Review the details and repost when ready."}
        </p>
      )}
      <div className="bidGrid">
        {bids.map((o) => {
          const u = who(o.sellerID);
          return (
            <div className="bid" key={o.updatedAt + o._id}>
              <div className="split">
                <L to={"/person/" + o.sellerID}>{u.username}</L>
                <Rating id={o.sellerID} />
              </div>
              <strong>{money(o.price)}</strong>{" "}
              {o.urgent && (o.posted ? "Posted price" : "Counteroffer")}
              <p>
                {u.experience} · {u.skills?.join(", ")}
              </p>
              <p className="pre">{o.offer}</p>
              <small>
                {o.eta && "ETA · " + o.eta + " · "}
                {o.deliveryTime} {o.deliveryTime === 1 ? "day" : "days"} ·{" "}
                {o.revisionNumber}{" "}
                {o.revisionNumber === 1 ? "revision" : "revisions"}
              </small>
              {o.sample && (
                <a href={pic(o.sample)} target="_blank" rel="noreferrer">
                  View sample
                </a>
              )}
              <div className="row">
                <L to={"/messages/" + o.sellerID}>Message</L>
                <L to={"/order/" + o._id}>
                  Review {o.status === "Pending" ? "offer" : "order"}
                </L>
              </div>
              {active && o.status === "Pending" && (
                <div className="row">
                  <button
                    className="btn"
                    disabled={!online}
                    onClick={() =>
                      confirm(
                        "Hire " +
                          u.username +
                          " for " +
                          money(o.price) +
                          "? " +
                          o.offer +
                          " · " +
                          o.deliveryTime +
                          " days",
                      ) &&
                      run("order/" + o._id, {
                        action: "Accept",
                        price: o.price,
                      })
                    }
                  >
                    Confirm hire
                  </button>
                  <button
                    onClick={() =>
                      run("shortlist/" + o._id, { on: !o.shortlisted })
                    }
                  >
                    {o.shortlisted ? "Shortlisted ✓" : "Shortlist"}
                  </button>
                  <button
                    onClick={() =>
                      confirm("Decline this offer?") &&
                      run("order/" + o._id, { action: "Cancel" })
                    }
                  >
                    Decline
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {!!l.matches?.length && active && (
        <details>
          <summary>Available matches · {l.matches.length}</summary>
          {l.matches.map((id) => (
            <div className="line" key={id}>
              <L to={"/person/" + id}>{who(id).username}</L>
              {who(id).city}
              <L to={"/messages/" + id}>Message</L>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
export function QuickReply({ listing: l, token }) {
  const { run, commission, online } = useApp(),
    now = useClock(),
    [busy, wait] = useState(false);
  const remaining = Math.ceil((Date.parse(l.deadline) - now) / 1000);
  async function respond(e) {
    e.preventDefault();
    if (busy || remaining <= 0) return;
    const posted = e.nativeEvent.submitter?.value === "posted",
      v = fields(e.currentTarget);
    if (posted) v.price = l.price;
    v.scope = v.scope?.trim() || "I can deliver the posted scope.";
    if (!posted && Number(v.price) === l.price) {
      alert(
        "Enter a different price for a counteroffer, or accept the posted price.",
      );
      return;
    }
    if (
      !confirm(
        [
          l.title,
          l.description,
          money(v.price),
          time(l.start),
          v.eta,
          v.deliveryTime + " days",
          v.scope,
        ].join("\n"),
      )
    )
      return;
    wait(true);
    try {
      await run(
        "order",
        { ...v, posted, listing: l._id, key: token },
        (x) => "/order/" + x.id,
        "Response sent · Waiting for client",
      );
    } finally {
      wait(false);
    }
  }
  if (remaining <= 0) return <p>Offer window expired</p>;
  return (
    <form className="stack" onSubmit={respond}>
      <b>{remainingTime(remaining)} left</b>
      <F
        n="eta"
        t="ETA or earliest start"
        v="At the requested start"
        maxLength={100}
      />
      <F
        n="scope"
        t="Short note · optional"
        type="area"
        optional
        maxLength={500}
      />
      <Terms pkg={{ price: l.price, deliveryTime: 1, revisionNumber: 0 }} />
      {!!commission && (
        <label>
          <input type="checkbox" required name="acceptFee" /> I agree to the{" "}
          {commission}% fee
        </label>
      )}
      <button className="btn" disabled={busy || !online} value="posted">
        Accept posted price
      </button>
      <button className="outline" disabled={busy || !online} value="counter">
        Counteroffer
      </button>
      <small>Only the client can confirm the hire.</small>
    </form>
  );
}
