import React, {
  useState as state,
  useEffect as effect,
  useContext,
  createContext,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link as L,
  Routes,
  Route,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  Bell,
  Zap,
  ClipboardList,
  LayoutGrid,
  House,
  Menu,
  X,
  Search,
  ArrowUpRight,
  ArrowRight,
  PenTool,
  CodeXml,
  Camera,
  Megaphone,
  Video,
  Feather,
  BriefcaseBusiness,
  Shapes,
  Heart,
  Star,
  MapPin,
  CheckCircle2,
  MessageCircle,
  Download,
  Clock,
  ArrowLeft,
  Globe,
  Plus,
  ChevronRight,
} from "lucide-react";
import "./style.css";
const client = new QueryClient(),
  Ctx = createContext(),
  useApp = () => useContext(Ctx);
const icons = [
  PenTool,
  CodeXml,
  Camera,
  Megaphone,
  Video,
  Feather,
  BriefcaseBusiness,
  Shapes,
];
const labels = [
  "Graphic design",
  "Web development",
  "Photography",
  "Digital marketing",
  "Video editing",
  "Writing & translation",
  "Business support",
  "Other services",
];
const money = (n) => "US$" + Number(n).toLocaleString("en-US"),
  time = (d) =>
    new Date(d).toLocaleString("en-GB", {
      timeZone: "Africa/Harare",
      dateStyle: "medium",
      timeStyle: "short",
    }) + " CAT",
  day = (d) =>
    new Date(d).toLocaleDateString("en-GB", {
      timeZone: "Africa/Harare",
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
  open = (l) => l.open && (!l.deadline || Date.parse(l.deadline) > Date.now()),
  fields = (f) => Object.fromEntries(new FormData(f)),
  pic = (id) => "/api/assets/" + id;
async function read(file) {
  if (!file?.size) return "";
  if (file.size > 5242880) throw Error("Image exceeds 5 MB");
  return new Promise((ok, no) => {
    let r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = no;
    r.readAsDataURL(file);
  });
}
async function api(path, b) {
  const r = await fetch(
    "/api/" + path,
    b
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Bloom": "1" },
          body: JSON.stringify(b),
        }
      : {},
  );
  const x = await r
    .json()
    .catch(() => ({ error: "Service busy. Please retry." }));
  if (!r.ok) throw Error(x.error);
  return x;
}
function Brand() {
  return (
    <L to="/" className="brand">
      <img src="/flower.svg" width="35" alt="" />
      BasaBloom
    </L>
  );
}
function publicSnapshot() {
  try {
    const v = JSON.parse(localStorage.getItem("bloom-public"));
    if (v && Date.now() - v.time < 86400000) return v;
  } catch {}
}
async function loadState() {
  const data = await api("state");
  const listings = data.listings
    .filter(open)
    .slice(0, 60)
    .map(({ match, matches, cover, ...l }) => l);
  const owners = new Set(listings.map((l) => l.userID));
  const users = data.users
    .filter((u) => owners.has(u._id))
    .map(({ _id, username, city }) => ({ _id, username, city }));
  try {
    localStorage.setItem(
      "bloom-public",
      JSON.stringify({
        listings,
        users,
        categories: data.categories,
        reviews: [],
        time: Date.now(),
      }),
    );
  } catch {}
  return data;
}
function App() {
  const {
    data: live,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["state"],
    queryFn: loadState,
    refetchInterval: location.pathname.startsWith("/messages") ? 5000 : 30000,
    retry: 1,
  });
  const [toast, set] = state(""),
    [menu, toggle] = state(false),
    [install, prompt] = state(),
    [online, net] = state(navigator.onLine);
  const navigate = useNavigate(),
    loc = useLocation(),
    timer = useRef();
  const say = (s) => {
    set(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => set(""), 4500);
  };
  effect(() => {
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      prompt(e);
    });
    addEventListener("offline", () => net(false));
    addEventListener("online", () => {
      net(true);
      refetch();
    });
  }, []);
  effect(() => {
    toggle(false);
    window.scrollTo(0, 0);
  }, [loc.key]);
  const data = live || (!online || isError ? publicSnapshot() : null);
  const me = data?.me;
  effect(() => {
    if (!me || !online || !window.EventSource) return;
    const stream = new EventSource("/api/events");
    let pending;
    stream.onmessage = () => {
      clearTimeout(pending);
      pending = setTimeout(() => refetch(), 150);
    };
    return () => {
      stream.close();
      clearTimeout(pending);
    };
  }, [me?._id, online]);

  async function run(path, b = {}, go, msg = "Saved") {
    try {
      if (!navigator.onLine || data?.time)
        throw Error("Reconnect before continuing.");
      let result = await api(path, typeof b === "function" ? await b() : b);
      if (path === "logout") {
        location.replace("/");
        return;
      }
      await refetch();
      if (go) navigate(typeof go === "function" ? go(result) : go);
      if (msg) say(msg);
      return result;
    } catch (e) {
      say(e.message);
    }
  }
  const who = (id) =>
    data.users.find((u) => u._id === id) || { username: "Unavailable" };
  const context = {
    ...data,
    online: online && !data?.time,
    me,
    run,
    say,
    who,
    navigate,
    loc,
  };
  const count = data?.notices?.filter((n) => !n.seen).length;
  const links = (
    <>
      <L to="/browse">Find services</L>
      <L to="/requests">Find work</L>
      <L to="/post/request">Post a brief</L>
      <L to="/post/urgent" className="now">
        <Zap size={16} />
        Find someone now
      </L>
      {me ? (
        <>
          <L to="/work">Workspace</L>
          <L to="/messages" aria-label="Messages">
            <MessageCircle size={21} />
          </L>
          <L to="/alerts" aria-label="Notifications">
            <Bell size={21} />
            {count > 0 && <b className="dot">{count}</b>}
          </L>
          <L to="/profile" className="avatar">
            {me.username[0]}
          </L>
        </>
      ) : (
        <>
          <L to="/login">Sign in</L>
          <L to="/join" className="btn">
            Join free <ArrowUpRight size={17} />
          </L>
        </>
      )}
    </>
  );
  return (
    <Ctx.Provider value={context}>
      <header>
        <div className="wrap bar">
          <Brand />
          <nav className={menu ? "show" : ""}>{links}</nav>
          {!me && (
            <L className="mobile mobileJoin" to="/join">
              Join free <ArrowUpRight size={15} />
            </L>
          )}
          <button
            className="mobile"
            onClick={() => toggle(!menu)}
            aria-label="Menu"
            aria-expanded={menu}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      {(!online || isError) && (
        <aside>
          {data?.time
            ? "Offline • Recent public listings. Reconnect for current availability."
            : "Connection unavailable. Live actions need a connection."}{" "}
          <button onClick={() => refetch()}>Retry</button>
        </aside>
      )}
      <main className="wrap" key={loc.key + ":" + (me?._id || "public")}>
        {data ? (
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/requests" element={<Browse requests />} />
            <Route path="/item/:id" element={<Detail />} />
            <Route path="/person/:id" element={<Person />} />
            <Route path="/help" element={<Guide />} />
            <Route path="/access/:type" element={<Access />} />
            <Route path="/login" element={<Auth />} />
            <Route path="/join" element={<Auth join />} />
            {Object.entries({
              "edit/:id": Post,
              "post/:kind": Post,
              work: Work,
              payments: Payments,
              profile: Profile,
              "order/:id": Order,
              messages: Messages,
              "messages/:id": Messages,
              alerts: Alerts,
              admin: Admin,
            }).map(([p, C]) => (
              <Route key={p} path={"/" + p} element={me ? <C /> : <Auth />} />
            ))}
            <Route path="*" element={<Empty />} />
          </Routes>
        ) : (
          <section>
            <h1>
              {isError || !online ? "You’re offline" : "Opening BasaBloom…"}
            </h1>
            <p>
              {isError || !online
                ? "Reconnect to refresh listings or view your private workspace."
                : ""}
            </p>
          </section>
        )}
      </main>
      <footer>
        <div className="wrap bar">
          <Brand />
          <small>Zimbabwe · USD</small>
          <L to="/help">Help & safety</L>
          <L to="/post/service">Sell a service</L>
          <button
            onClick={async () => {
              if (install) {
                await install.prompt();
                prompt(null);
              } else
                say(
                  "Use your browser menu → Install app or Share → Add to Home Screen.",
                );
            }}
          >
            <Download size={16} /> Install app
          </button>
        </div>
      </footer>
      {me && (
        <div className="dock" aria-label="Quick navigation">
          {[
            [House, "/", "Home"],
            [LayoutGrid, "/browse", "Browse"],
            [BriefcaseBusiness, "/work", "Work"],
            [MessageCircle, "/messages", "Chat"],
            [Bell, "/alerts", "Alerts"],
          ].map(([Icon, to, t]) => (
            <L
              key={to}
              to={to}
              aria-current={
                loc.pathname === to || loc.pathname.startsWith(to + "/")
                  ? "page"
                  : undefined
              }
            >
              <Icon size={20} />
              {t}
              {to === "/alerts" && count > 0 && <b className="dot">{count}</b>}
            </L>
          ))}
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </Ctx.Provider>
  );
}
function Home() {
  const { categories, listings } = useApp(),
    latest = listings
      .filter((l) => open(l) && l.kind === "service")
      .slice(0, 6);
  return (
    <>
      <div className="hero">
        <div className="copy">
          <div className="eyebrow">
            <span /> ZIMBABWE’S FREELANCE MARKETPLACE
          </div>
          <h1>
            Find local talent.
            <br />
            <em>Get it done.</em>
          </h1>
          <p>
            Hire independent professionals across Zimbabwe for creative, digital
            and business services.
          </p>
          <form className="search" action="/browse">
            <Search size={21} />
            <input
              aria-label="Search services"
              name="q"
              placeholder="What do you need help with?"
            />
            <button className="btn">
              Search <ArrowRight size={18} />
            </button>
          </form>
          <div className="popular">
            <b>Try</b>
            {["Logo design", "Website", "Photography"].map((t) => (
              <L key={t} to={"/browse?q=" + t}>
                {t}
              </L>
            ))}
          </div>
        </div>
        <div className="art">
          <div className="portrait" />
          <svg viewBox="0 0 100 100" className="spark" aria-hidden="true">
            {[0, 30, 60, 90, 120, 150].map((a) => (
              <rect
                key={a}
                x="45"
                width="10"
                height="100"
                rx="5"
                fill="#c3fa74"
                transform={"rotate(" + a + " 50 50)"}
              />
            ))}
          </svg>
          <L to="/browse?cat=Photography" className="tag">
            <span>
              <Camera />
            </span>
            Photography
            <ArrowUpRight size={18} />
          </L>
        </div>
      </div>
      <section>
        <div className="split">
          <h2>Explore categories</h2>
          <L to="/browse">
            All services <ArrowRight size={17} />
          </L>
        </div>
        <div className="cats">
          {categories.slice(0, 6).map((c, i) => {
            let I = icons[i];
            return (
              <L to={"/browse?cat=" + c} key={c}>
                <span className={"c" + i}>
                  <I size={25} />
                </span>
                {labels[i]}
                <ArrowUpRight className="corner" size={18} />
              </L>
            );
          })}
        </div>
      </section>
      {latest.length > 0 && (
        <section>
          <h2>New on BasaBloom</h2>
          <Cards list={latest} />
        </section>
      )}
      <div className="pathways">
        <L to="/post/urgent">
          <Zap />
          <div>
            <h3>Find someone now</h3>
            <p>Set a start time and reach available providers in your city.</p>
          </div>
          <ArrowUpRight />
        </L>
        <L to="/post/request">
          <ClipboardList />
          <div>
            <h3>Post a brief</h3>
            <p>Share your budget and compare offers for a custom project.</p>
          </div>
          <ArrowUpRight />
        </L>
        <L to="/post/service">
          <BriefcaseBusiness />
          <div>
            <h3>Sell your skills</h3>
            <p>Set your prices and let clients discover your services.</p>
          </div>
          <ArrowUpRight />
        </L>
      </div>
    </>
  );
}
function Empty({ children }) {
  return (
    <div className="empty">
      {children || "This page is unavailable."}
      <br />
      <L to="/browse">Browse services →</L>
    </div>
  );
}
function Rating({ id }) {
  const { reviews } = useApp();
  const ratings = reviews.filter((x) => x.sellerID === id);
  if (!ratings.length) return null;
  return (
    <span className="rating">
      <Star size={14} fill="currentColor" />
      {(
        ratings.reduce((s, r) => s + r.review.star, 0) / ratings.length
      ).toFixed(1)}{" "}
      ({ratings.length})
    </span>
  );
}
function Cards({ list }) {
  const { who, me, run, navigate, categories } = useApp();
  return (
    <div className="cards">
      {list.map((l) => {
        let i = categories.indexOf(l.category),
          I = icons[i],
          saved = me?.saved.includes(l._id);
        return (
          <article key={l._id}>
            <L to={"/item/" + l._id}>
              {l.cover ? (
                <img
                  className="cover"
                  src={pic(l.cover)}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <div className={"cover c" + i}>
                  <I size={44} />
                </div>
              )}
              <div className="pad">
                <small>
                  {l.urgent && "Urgent · "}
                  {l.category} · {l.remote ? "Remote" : l.city}{" "}
                  {!open(l) && "· Closed"}
                </small>
                <h3>{l.title}</h3>
                <p>
                  {who(l.userID).username}{" "}
                  {who(l.userID).verified && <CheckCircle2 size={15} />}{" "}
                  {l.kind === "service" && <Rating id={l.userID} />}
                </p>
                {l.start && (
                  <p className="green">
                    {time(l.start)} · {l.area || l.city}
                  </p>
                )}
                {l.match && <p className="green">{l.match.reason}</p>}
                <b>
                  {l.kind === "service" ? "From " : "Budget "}
                  {money(l.price)}
                </b>
                {l.deadline && !l.start && (
                  <small> · Closes {day(l.deadline)}</small>
                )}
              </div>
            </L>
            <button
              className="save"
              aria-label={saved ? "Remove saved" : "Save"}
              onClick={() =>
                me
                  ? run(
                      "save/" + l._id,
                      { save: !saved },
                      null,
                      saved ? "Removed" : "Saved",
                    )
                  : navigate("/login")
              }
            >
              <Heart size={18} fill={saved ? "#12755a" : "none"} />
            </button>
          </article>
        );
      })}
    </div>
  );
}
function Browse({ requests }) {
  const { categories, listings, who } = useApp(),
    [q, update] = useSearchParams();
  const get = (k) => q.get(k) || "";
  const change = (k, v) => {
    q.set(k, v);
    update(q, { replace: true });
  };
  let list = listings.filter(
    (l) =>
      open(l) &&
      l.kind === (requests ? "request" : "service") &&
      (!get("cat") || l.category === get("cat")) &&
      (!get("city") || (l.remote ? "Remote" : l.city) === get("city")) &&
      (!get("available") || who(l.userID).available) &&
      (!+get("max") || l.price <= +get("max")) &&
      get("q")
        .toLowerCase()
        .split(" ")
        .every((w) =>
          [
            l.title,
            l.description,
            l.area,
            l.city,
            l.category,
            labels[categories.indexOf(l.category)],
            who(l.userID).username,
            ...l.skills,
          ]
            .join(" ")
            .toLowerCase()
            .includes(w),
        ),
  );
  if (get("sort") === "urgent") list = list.filter((l) => l.urgent);
  if (get("sort") === "price") list.sort((a, b) => a.price - b.price);
  if (get("sort") === "fit")
    list.sort((a, b) => (b.match?.score || 0) - (a.match?.score || 0));
  return (
    <section>
      <div className="split">
        <h1>{requests ? "Client briefs" : "Find services"}</h1>
        <L className="btn" to={requests ? "/post/service" : "/post/request"}>
          {requests ? "List a service" : "Post a brief"} <Plus size={18} />
        </L>
      </div>
      <div className="row">
        {requests ? (
          <L className="chip" to="/requests?sort=urgent">
            <Zap size={15} />
            Urgent briefs
          </L>
        ) : (
          <button
            className={"chip " + (get("available") ? "active" : "")}
            aria-pressed={!!get("available")}
            onClick={() => change("available", get("available") ? "" : "1")}
          >
            Available now
          </button>
        )}
        {q.toString() && (
          <L to={requests ? "/requests" : "/browse"}>Clear filters</L>
        )}
      </div>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          update(new URLSearchParams(new FormData(e.currentTarget)));
        }}
      >
        {get("available") && <input type="hidden" name="available" value="1" />}
        <input
          type="search"
          aria-label="Keywords"
          name="q"
          defaultValue={get("q")}
          placeholder="Keywords or skills"
        />
        {[
          ["cat", "Any category", categories],
          [
            "city",
            "All locations",
            [
              "Remote",
              ...new Set(listings.filter((l) => !l.remote).map((l) => l.city)),
            ],
          ],
        ].map(([k, t, arr]) => (
          <select key={k} name={k} aria-label={t} defaultValue={get(k)}>
            <option value="">{t}</option>
            {arr.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ))}
        <input
          name="max"
          type="number"
          min="1"
          aria-label="Maximum USD"
          placeholder="Max USD"
          defaultValue={get("max")}
        />
        <select aria-label="Order" name="sort" defaultValue={get("sort")}>
          <option value="">Newest</option>
          <option value="price">Lowest price</option>
          {requests && (
            <>
              <option value="fit">Best match</option>
              <option value="urgent">Urgent only</option>
            </>
          )}
        </select>
        <button className="btn">Search</button>
      </form>
      {list.length ? (
        <Cards list={list} />
      ) : (
        <Empty>
          No open {requests ? "briefs" : "services"} here yet.{" "}
          <L to={requests ? "/post/service" : "/post/request"}>
            {requests ? "Create a service" : "Invite proposals with a brief"} →
          </L>
        </Empty>
      )}
    </section>
  );
}
function Form({ submit, children, button = "Save", cls = "" }) {
  const [pending, set] = state(false),
    { say } = useApp();
  return (
    <form
      className={"stack " + cls}
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending) return;
        set(true);
        const f = e.currentTarget;
        try {
          await submit(fields(f), f);
        } catch (err) {
          say(err.message);
        } finally {
          set(false);
        }
      }}
    >
      {children}
      <button className="btn" disabled={pending}>
        {pending ? "Working…" : button}
      </button>
    </form>
  );
}
function F({ n, t, type = "text", v = "", options, optional, ...rest }) {
  let p = { name: n, defaultValue: v, required: !optional, ...rest };
  return (
    <label>
      {t}
      {options ? (
        <select {...p}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : type === "area" ? (
        <textarea rows={4} {...p} />
      ) : (
        <input type={type} {...p} />
      )}
    </label>
  );
}
function Upload({ t = "Cover image", n = "cover" }) {
  return (
    <label>
      {t} · optional
      <input type="file" name={n} accept="image/jpeg,image/png,image/webp" />
      <small>JPEG, PNG or WebP up to 5 MB</small>
    </label>
  );
}
function Auth({ join }) {
  const { me, loc, run, mailReady } = useApp();
  const next =
    loc.pathname === "/join" || loc.pathname === "/login"
      ? new URLSearchParams(loc.search).get("next") || "/work"
      : loc.pathname;
  const route =
    /^\/(work|post|item|order|edit|person|messages|profile|alerts|payments|admin)(\/[a-z0-9]+)?$/.test(
      next,
    )
      ? next
      : "/work";
  if (me) return <L to="/work">Open workspace</L>;
  return (
    <section className="narrow panel">
      <h2>{join ? "Join BasaBloom" : "Sign in to continue"}</h2>
      <p>Buy and sell from one account.</p>
      {route === "/post/urgent" && (
        <p>
          Continue to choose a start time and match with available providers.
        </p>
      )}
      {join && (
        <small>
          Your profile name and town are public.{" "}
          <L to="/help">Read about privacy and direct payments.</L>
        </small>
      )}
      <Form
        button={join ? "Create account" : "Sign in"}
        submit={(b) =>
          run("auth", { ...b, register: !!join }, route, "Welcome to BasaBloom")
        }
      >
        {join && (
          <>
            <F t="Public name" n="username" />
            <F t="City or town" n="city" />
          </>
        )}
        <F n="email" t="Email" type="email" />
        <F
          n="password"
          t="Password · 10+ characters"
          minLength={10}
          type="password"
        />
      </Form>
      {!join && mailReady && (
        <p>
          <L to="/access/reset">Forgot password?</L>
        </p>
      )}
      <L
        to={(join ? "/login" : "/join") + "?next=" + encodeURIComponent(route)}
      >
        {join ? "Already registered? Sign in" : "New here? Create an account"} →
      </L>
    </section>
  );
}
function Terms({ i = "", pkg }) {
  return (
    <div className="trio">
      {[
        ["price", "Price (USD)", 1, 100000],
        ["deliveryTime", "Days to deliver", 1, 365],
        ["revisionNumber", "Revisions", 0, 20],
      ].map(([n, t, min, max]) => (
        <F
          key={n}
          n={n + i}
          t={t}
          type="number"
          min={min}
          max={max}
          v={pkg?.[n] ?? (n === "revisionNumber" ? 1 : "")}
        />
      ))}
    </div>
  );
}
function Post() {
  const { categories, me, run, listings } = useApp(),
    { kind: mode, id } = useParams(),
    old = listings.find(
      (l) => l._id === id && l.userID === me._id && l.kind === "service",
    ),
    kind = id ? "service" : mode === "urgent" ? "request" : mode,
    [urgent, urgency] = state(mode === "urgent"),
    [site, onSite] = state(mode === "urgent" || (!!old && !old.remote)),
    service = kind === "service",
    [count, set] = state(old?.packages.length || 1);
  if (id && !old) return <Empty />;
  async function send(b) {
    const packages = Array.from({ length: count }, (_, i) =>
      Object.fromEntries(
        ["title", "price", "shortDesc", "deliveryTime", "revisionNumber"].map(
          (k) => [k, b[k + i]],
        ),
      ),
    );
    await run(
      "listing",
      {
        ...b,
        kind,
        edit: id,
        urgent,
        packages,
        cover: await read(b.cover),
        remote: b.location === "Remote",
      },
      (x) => "/item/" + x.id,
      "Published",
    );
  }
  return (
    <section className="narrow">
      <h1>
        {id
          ? "Edit service"
          : service
            ? "List a service"
            : urgent
              ? "Find someone now"
              : "Post a brief"}
      </h1>
      <p>
        {service
          ? "Show clients exactly what they will receive."
          : urgent
            ? "Choose a start time in Zimbabwe. We’ll alert available providers who match your brief. You choose who to hire."
            : "Tell providers what you need and invite offers."}
      </p>
      <Form cls="panel" button="Publish" submit={send}>
        <F
          n="title"
          v={old?.title}
          t="Title"
          minLength={5}
          maxLength={120}
          placeholder={
            service
              ? "I will design a brand identity"
              : "Logo and stationery for a new café"
          }
        />
        <F
          n="description"
          v={old?.description}
          t="Description"
          minLength={15}
          type="area"
          maxLength={3000}
        />
        <F n="category" v={old?.category} t="Category" options={categories} />
        <F
          n="skills"
          v={old?.skills.join(", ")}
          t="Skills · separate with commas"
          placeholder="Logo design, illustration"
          optional
        />
        <div className="duo">
          <F
            n="location"
            v={site ? "On site" : "Remote"}
            onChange={(e) => onSite(e.target.value === "On site")}
            t="Work arrangement"
            options={["Remote", "On site"]}
          />
          <F n="city" t="City" v={old?.city || me.city} />
        </div>
        <Upload />
        {!service && (
          <label>
            <input
              type="checkbox"
              name="urgent"
              checked={urgent}
              onChange={(e) => urgency(e.target.checked)}
            />
            Find someone for a specific time
          </label>
        )}
        {urgent && site && (
          <F
            n="area"
            t="Suburb · optional"
            placeholder="Borrowdale"
            optional
            maxLength={60}
          />
        )}
        {!service && (
          <small>
            Briefs are public. Keep exact addresses and contact details private.
          </small>
        )}
        {service ? (
          <>
            {Array.from({ length: count }, (_, i) => (
              <fieldset key={i}>
                <legend>Package {i + 1}</legend>
                <F
                  n={"title" + i}
                  t="Name"
                  v={
                    old?.packages[i]?.title ||
                    ["Basic", "Standard", "Premium"][i]
                  }
                />
                <F
                  n={"shortDesc" + i}
                  t="Deliverables"
                  v={old?.packages[i]?.shortDesc}
                  maxLength={450}
                />
                <Terms i={i} pkg={old?.packages[i]} />
              </fieldset>
            ))}
            <div className="row">
              {count < 3 && (
                <button type="button" onClick={() => set(count + 1)}>
                  + Add package
                </button>
              )}
              {count > 1 && (
                <button type="button" onClick={() => set(count - 1)}>
                  Remove last
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="duo">
            <F n="price" t="Budget (USD)" type="number" min={1} />
            {urgent ? (
              <F n="start" t="Start · Harare time" type="datetime-local" />
            ) : (
              <F n="deadline" t="Proposals close · Harare time" type="date" />
            )}
          </div>
        )}
      </Form>
    </section>
  );
}
function Report({ target }) {
  const { run } = useApp();
  return (
    <details>
      <summary>Report a concern</summary>
      <Form
        submit={async (b, f) => {
          if (await run("report", { target, ...b }, null, "Report received")) {
            f.reset();
            f.parentElement.open = false;
          }
        }}
        button="Send report"
      >
        <F n="reason" t="What happened?" minLength={5} maxLength={800} />
      </Form>
    </details>
  );
}
function Person() {
  const { id } = useParams(),
    { who, me, listings, reviews } = useApp(),
    u = who(id);
  return (
    <section>
      <div className="panel">
        <div className="row">
          {u.image && <img className="avatar big" src={pic(u.image)} alt="" />}
          <h2>
            {u.username} {u.verified && <CheckCircle2 />}
          </h2>
        </div>
        <p>
          {[u.area, u.city, ...(u.skills || [])].filter(Boolean).join(" · ")}
        </p>
        <p>
          {u.available ? "Available for work" : "Availability unconfirmed"}{" "}
          <Rating id={id} />
        </p>
        <p>{u.description}</p>
        {me ? (
          me._id === id ? (
            <L to="/profile">Edit profile</L>
          ) : (
            <>
              <L className="btn" to={"/messages/" + id}>
                Message
              </L>
              <Report target={"person/" + id} />
            </>
          )
        ) : (
          <L to="/login">Sign in to message</L>
        )}
      </div>
      <Portfolio items={u.portfolio} />
      <Block id={id} />
      <h2>Services</h2>
      <Cards
        list={listings.filter(
          (l) => l.userID === id && l.kind === "service" && open(l),
        )}
      />
      <h2>Client reviews</h2>
      {reviews
        .filter((r) => r.sellerID === id)
        .map((r) => (
          <p key={r._id}>
            ★ {r.review.star}/5 · {r.review.description}
          </p>
        ))}
    </section>
  );
}
function Offers({ listing }) {
  const { orders, who } = useApp();
  const [sort, set] = state("price");
  const offers = orders
    .filter(
      (o) =>
        o.gigID === listing._id && ["Pending", "Active"].includes(o.status),
    )
    .sort((a, b) => a[sort] - b[sort]);
  return (
    <div className="offers">
      <h2>Compare offers · {offers.length}</h2>
      {offers.length > 1 && (
        <select
          aria-label="Sort offers"
          value={sort}
          onChange={(e) => set(e.target.value)}
        >
          <option value="price">Lowest price</option>
          <option value="deliveryTime">Fastest delivery</option>
        </select>
      )}
      {!offers.length && (
        <p>
          New offers will appear here. You’ll get an alert when someone
          responds.
        </p>
      )}
      {offers.map((o) => (
        <div className="event" key={o._id}>
          <div className="row">
            <L to={"/person/" + o.sellerID}>{who(o.sellerID).username}</L>
            <Rating id={o.sellerID} />
            <b>{money(o.price)}</b>
          </div>
          <p className="pre">{o.offer}</p>
          <small>
            {o.deliveryTime} days · {o.revisionNumber} revisions
          </small>
          <p>
            <L to={"/order/" + o._id}>
              Review {o.status === "Pending" ? "offer" : "order"}{" "}
              <ArrowRight size={16} />
            </L>
          </p>
        </div>
      ))}
      {!!listing.matches?.length && (
        <>
          <h3>Available matches</h3>
          <small>
            Nearby providers appear first. Availability is self-reported.
          </small>
          {listing.matches.map((id) => (
            <div className="line" key={id}>
              <L to={"/person/" + id}>{who(id).username}</L>
              <small>{who(id).area || who(id).city}</small>
              <L to={"/messages/" + id}>Message</L>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
function Detail() {
  const { id } = useParams(),
    { me, listings, who, run, reviews, orders, commission } = useApp(),
    l = listings.find((x) => x._id === id);
  const [idx, index] = state(0),
    [key] = state(() => crypto.randomUUID());
  if (!l) return <Empty />;
  const owner = me?._id === l.userID,
    service = l.kind === "service",
    pending = orders?.find((o) => o.gigID === id && o.status === "Pending"),
    p = l.packages[idx] || l.packages[0],
    u = who(l.userID);
  return (
    <section>
      <L to={service ? "/browse" : "/requests"}>
        <ArrowLeft size={16} /> {service ? "Services" : "Briefs"}
      </L>
      <div className="columns">
        <div>
          <p className="green">
            {l.urgent && "Urgent · "}
            {l.category} · {l.remote ? "Remote" : l.city}
          </p>
          <h1>{l.title}</h1>
          <L to={"/person/" + u._id}>
            {u.username} {u.verified && <CheckCircle2 size={17} />}{" "}
            <ArrowUpRight size={17} />
          </L>
          {l.cover && <img className="full" src={pic(l.cover)} alt={l.title} />}
          <p className="pre">{l.description}</p>
          <div className="row">
            {l.skills.map((s) => (
              <small className="chip" key={s}>
                {s}
              </small>
            ))}
          </div>
          {l.match && <p>Matches your profile · {l.match.reason}</p>}
          {reviews
            .filter((r) => r.gigID === id)
            .map((r) => (
              <p key={r._id}>
                ★ {r.review.star}/5 · {r.review.description}
              </p>
            ))}
          {owner && !service && <Offers listing={l} />}
          {me && !owner && <Report target={"item/" + id} />}
        </div>
        <div className="panel">
          {service ? (
            <>
              <div className="row">
                {l.packages.map((v, i) => (
                  <button
                    className={"chip " + (idx === i ? "active" : "")}
                    key={i}
                    onClick={() => index(i)}
                  >
                    {v.title}
                  </button>
                ))}
              </div>
              <h2>{money(p.price)}</h2>
              <p>{p.shortDesc}</p>
              <small>
                {p.deliveryTime} days · {p.revisionNumber} revisions
              </small>
            </>
          ) : (
            <>
              <h2>{money(l.price)} budget</h2>
              {l.start ? (
                <p>
                  Starts {time(l.start)}
                  <br />
                  {l.remote
                    ? "Remote"
                    : [l.area, l.city].filter(Boolean).join(", ")}{" "}
                  · Offers close at start
                </p>
              ) : (
                <p>Closes {day(l.deadline)}</p>
              )}
            </>
          )}
          {owner ? (
            <>
              <p>You published this {service ? "service" : "brief"}.</p>
              {service && (
                <p>
                  <L to={"/edit/" + id}>Edit service →</L>
                </p>
              )}
              {!l.awarded && (
                <button
                  className="btn"
                  onClick={() =>
                    run("listing/" + id + "/toggle", { open: !l.open })
                  }
                >
                  {l.open ? "Pause listing" : "Reopen listing"}
                </button>
              )}
              <p>
                <L to="/work">Manage orders →</L>
              </p>
            </>
          ) : !open(l) ? (
            <p>Closed</p>
          ) : pending && !service ? (
            <L to={"/order/" + pending._id}>View your offer →</L>
          ) : me && l.urgent && !l.match ? (
            <p>
              This request needs an available provider with matching skills and
              location. <L to="/profile">View profile settings</L>
            </p>
          ) : !me ? (
            <p>
              <L className="btn" to={"/login?next=/item/" + id}>
                Sign in to {service ? "order" : "send an offer"}
              </L>
            </p>
          ) : (
            <>
              <Form
                button={service ? "Request order" : "Submit proposal"}
                submit={(b) =>
                  run(
                    "order",
                    { ...b, key, listing: id, package: p?._id },
                    (x) => "/order/" + x.id,
                    "Sent",
                  )
                }
              >
                <F
                  n="scope"
                  t={
                    service
                      ? "Your requirements"
                      : "Your offer and deliverables"
                  }
                  type="area"
                  minLength={5}
                />
                {!service && <Terms />}
                {!service && !!commission && (
                  <label>
                    <input type="checkbox" required name="acceptFee" />I agree
                    to a {commission}% provider fee on completion, invoiced
                    separately.
                  </label>
                )}
                <small>
                  Both parties agree before work starts. Pay the provider
                  directly. BasaBloom does not hold funds.
                </small>
              </Form>
              <L to={"/messages/" + l.userID}>
                <MessageCircle size={18} /> Message {u.username}
              </L>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
function Work() {
  const { me, listings, orders, who, admin, run } = useApp(),
    [tab, set] = state("Orders"),
    id = me._id;
  const list =
    tab === "Saved"
      ? listings.filter((l) => me.saved.includes(l._id))
      : tab === "Matches"
        ? listings
            .filter((l) => l.match && open(l))
            .sort((a, b) => b.match.score - a.match.score)
        : listings.filter((l) => l.userID === id);
  return (
    <section>
      <div className="split">
        <h1>Workspace</h1>
        <div className="row">
          <L to="/post/service" className="btn">
            List a service
          </L>
          <L to="/post/request">Post a brief</L>
          <L to="/post/urgent" className="now">
            <Zap size={16} />
            Find someone now
          </L>
          {admin && <L to="/admin">Moderation</L>}
        </div>
      </div>
      <p>
        Welcome, {me.username}. <L to="/payments">Payment records</L> ·{" "}
        <L to="/profile">Edit profile & alerts →</L>
      </p>
      <button
        className={"chip " + (me.available ? "active" : "")}
        onClick={() => run("availability", { available: !me.available })}
        aria-pressed={me.available}
      >
        {me.available
          ? "Available for work · Pause"
          : "Unavailable · Set available"}
      </button>
      <Stats
        items={[
          [
            "In progress",
            orders.filter((o) =>
              ["Active", "Revision", "Delivered"].includes(o.status),
            ).length,
          ],
          ["Completed", orders.filter((o) => o.status === "Completed").length],
          [
            "Open listings",
            listings.filter((l) => l.userID === id && open(l)).length,
          ],
        ]}
      />
      <div className="row tabs">
        {["Orders", "My listings", "Matches", "Saved"].map((s) => (
          <button
            className={"chip " + (s === tab ? "active" : "")}
            key={s}
            onClick={() => set(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {tab === "Orders" ? (
        orders.length ? (
          orders.map((o) => (
            <L className="line" to={"/order/" + o._id} key={o._id}>
              <div>
                <small>
                  {o.buyerID === id
                    ? "Buying from " + who(o.sellerID).username
                    : "Selling to " + who(o.buyerID).username}
                </small>
                <h3>{o.title}</h3>
                <small>
                  {money(o.price)} · {o.paid}
                </small>
              </div>
              <span className="chip">{o.status}</span>
              <ChevronRight />
            </L>
          ))
        ) : (
          <Empty>Requests and proposals will appear here.</Empty>
        )
      ) : list.length ? (
        <Cards list={list} />
      ) : (
        <Empty>
          {tab === "Matches" ? (
            <L to="/profile">
              Set availability and skills for matching alerts.
            </L>
          ) : (
            "No listings here yet."
          )}
        </Empty>
      )}
    </section>
  );
}
function Checkout({ order: o, buyer }) {
  const { run } = useApp();
  if (!o.paynow) return null;
  return (
    <div className="stack">
      {buyer &&
        o.paid === "Unrecorded" &&
        ["Active", "Revision", "Delivered", "Completed"].includes(o.status) && (
          <>
            <small>
              Pay directly to the provider via Paynow Zimbabwe. Your email goes
              to Paynow for checkout.
            </small>
            <button
              className="btn"
              onClick={async () => {
                const r = await run(
                  "checkout/" + o._id,
                  {},
                  null,
                  "Opening Paynow…",
                );
                if (r?.checkout) location.assign(r.checkout);
              }}
            >
              Pay {money(o.price)} with Paynow ↗
            </button>
          </>
        )}
      {o.resume && !["Disputed", "Cancelled"].includes(o.status) && (
        <a className="btn" href={o.resume}>
          Resume checkout ↗
        </a>
      )}
      {o.paymentReference && (
        <small>Paynow reference · {o.paymentReference}</small>
      )}
      {o.paid.startsWith("Paynow") && (
        <button
          onClick={() =>
            run("payment/" + o._id, {}, null, "Payment status checked")
          }
        >
          Check payment status
        </button>
      )}
    </div>
  );
}
function Order() {
  const { id } = useParams(),
    { orders, me, who, run } = useApp(),
    o = orders.find((x) => x._id === id);
  if (!o) return <Empty />;
  const buyer = o.buyerID === me._id,
    other = buyer ? o.sellerID : o.buyerID,
    s = o.status,
    send = (action, b = {}) =>
      run("order/" + id, { action, ...b }, null, "Order updated");
  const action = (t) => (
    <button
      className="btn"
      onClick={() => {
        const prompt = {
          "Payment sent":
            "Confirm that you already paid " +
            money(o.price) +
            " directly. This does not send funds.",
          "Receipt confirmed":
            "Have you checked your own account and received " +
            money(o.price) +
            "?",
          Approve: "Approve this delivery and complete the order?",
          Cancel: "Cancel this pending order?",
          Accept:
            "Confirm the scope and " +
            money(o.price) +
            " price?" +
            (!buyer && o.commission
              ? " You agree to a " +
                o.commission +
                "% provider fee on completion."
              : ""),
        };
        if (!prompt[t] || window.confirm(prompt[t]))
          send(t, { acceptFee: t === "Accept" && !!o.commission });
      }}
    >
      {t}
    </button>
  );
  const note = (t) => (
    <Form
      button={t}
      submit={async (b) =>
        send(t, { text: b.text, star: b.star, file: await read(b.file) })
      }
    >
      {t === "Review" && (
        <F n="star" t="Rating out of 5" options={[5, 4, 3, 2, 1]} />
      )}
      <F
        n="text"
        type="area"
        t={
          t === "Deliver"
            ? "Delivery notes or secure file link"
            : t === "Review"
              ? "Public review"
              : t + " details"
        }
        minLength={5}
      />
      {t === "Deliver" && (
        <label>
          Private delivery file · optional
          <input
            type="file"
            name="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
          />
          <small>Image or PDF up to 5 MB. Files are not virus-scanned.</small>
        </label>
      )}
    </Form>
  );
  return (
    <section>
      <L to="/work">← Workspace</L>
      <h1>{o.title}</h1>
      <div className="columns">
        <div>
          <div className="row">
            <span className="chip active">{s}</span>
            <b>{money(o.price)}</b>
            <span>
              {o.due ? "Due " + day(o.due) : o.deliveryTime + " days"} ·{" "}
              {o.revisionNumber - o.used} revisions left
            </span>
          </div>
          {o.start && (
            <p className="green">
              Starts {time(o.start)} ·{" "}
              {o.remote
                ? "Remote"
                : [o.area, o.city].filter(Boolean).join(", ")}
            </p>
          )}
          <p className="pre">{o.scope}</p>
          {!buyer && !!o.commission && (
            <p>
              Provider fee on completion ·{" "}
              {money((o.price * o.commission) / 100)} ({o.commission}%).{" "}
              {o.settledAt
                ? "Received " + day(o.settledAt)
                : "Invoiced separately."}
            </p>
          )}
          {buyer && s === "Completed" && o.kind === "service" && (
            <p>
              <L to={"/item/" + o.gigID}>Book this service again →</L>
            </p>
          )}
          <L to={"/messages/" + other}>
            <MessageCircle size={18} /> Message {who(other).username}
          </L>
          <h2>Activity</h2>
          {o.history.map((e) => (
            <div className="event" key={e._id}>
              <b>{e.action}</b> ·{" "}
              {e.by === "Paynow" ? "Paynow" : who(e.by).username}{" "}
              <small>{day(e.at)}</small>
              {e.text && <p className="pre">{e.text}</p>}
              {e.asset && (
                <a href={pic(e.asset)} target="_blank" rel="noreferrer">
                  Open delivery file ↗
                </a>
              )}
            </div>
          ))}
        </div>
        <div className="panel">
          <h3>{buyer ? "Client" : "Provider"} actions</h3>
          {s === "Pending" && (
            <>
              <p>
                Waiting for{" "}
                {buyer === (o.kind === "request") ? "you" : "the other party"}{" "}
                to confirm the scope and price.
              </p>
              <div className="row">
                {buyer === (o.kind === "request") && action("Accept")}
                {action("Cancel")}
              </div>
            </>
          )}
          {["Active", "Revision"].includes(s) && !buyer && note("Deliver")}
          {s === "Delivered" && buyer && (
            <>
              {action("Approve")}
              {o.used < o.revisionNumber && note("Request revision")}
            </>
          )}
          {s === "Completed" && buyer && !o.review && note("Review")}
          {s === "Completed" && !buyer && !!o.commission && (
            <p>
              Invoice {o._id} · {money((o.price * o.commission) / 100)}{" "}
              {o.settledAt ? "settled" : "due"}
            </p>
          )}
          {s === "Disputed" && (
            <p>
              Flagged for staff review. Use messages to discuss a resolution.
            </p>
          )}
          <hr />
          <h3>Payment</h3>
          <b>{o.paid}</b>
          <Checkout order={o} buyer={buyer} />
          <p>
            {o.paid.startsWith("Paynow")
              ? "Use the recorded Paynow status. Do not pay twice."
              : "For direct settlement, pay " +
                money(o.price) +
                " to " +
                who(o.sellerID).username +
                ". Only confirm after checking your own account. Direct payments are self-reported."}{" "}
            Never share a PIN.
          </p>
          {["Active", "Revision", "Delivered", "Completed"].includes(s) && (
            <>
              {buyer && o.paid === "Unrecorded" && action("Payment sent")}
              {!buyer &&
                o.paid === "Buyer reported" &&
                action("Receipt confirmed")}
              <details>
                <summary>Raise a dispute</summary>
                {note("Dispute")}
              </details>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
async function subscription() {
  return (await navigator.serviceWorker.ready).pushManager.getSubscription();
}
function Profile() {
  const { me, run, categories, vapid, say, mailReady, reviewer } = useApp(),
    [device, set] = state(false);
  effect(() => {
    if (vapid && "PushManager" in window)
      subscription()
        .then((s) => set(!!s))
        .catch(() => say("Device notifications unavailable"));
  }, []);
  async function toggle() {
    try {
      let s = await subscription();
      if (!s) {
        if ((await Notification.requestPermission()) !== "granted")
          throw Error("Push permission is off");
        s = await (
          await navigator.serviceWorker.ready
        ).pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapid,
        });
      }
      if (await run("device", { ...s.toJSON(), remove: device })) {
        if (device) await s.unsubscribe();
        set(!device);
      }
    } catch (e) {
      say(e.message);
    }
  }
  return (
    <section className="narrow">
      <div className="split">
        <h1>Profile</h1>
        <button
          onClick={() =>
            run("logout", async () => ({
              endpoint:
                "PushManager" in window && navigator.serviceWorker.controller
                  ? (await subscription())?.endpoint
                  : null,
            }))
          }
        >
          Sign out
        </button>
      </div>
      <L to={"/person/" + me._id}>Preview public profile →</L>
      <p>
        {me.email} ·{" "}
        {me.emailConfirmed ? (
          "Email confirmed"
        ) : mailReady ? (
          <button
            onClick={() =>
              run(
                "mail",
                { type: "verify" },
                null,
                "Check your inbox to confirm your email.",
              )
            }
          >
            Send verification link
          </button>
        ) : (
          "Email unconfirmed"
        )}
      </p>
      <details>
        <summary>Account ID and verification</summary>
        <p>Account ID · {me._id}</p>
        <p>
          Staff check the public work history and portfolio. Changing your
          public name removes an existing badge. Never upload identity
          documents.
        </p>
        {me.verified ? (
          <b>Profile checked</b>
        ) : me.verificationPending ? (
          <b>Review requested</b>
        ) : reviewer ? (
          <button
            onClick={() => run("verification", {}, null, "Review requested")}
          >
            Request profile review
          </button>
        ) : (
          <small>Staff reviews are currently unavailable.</small>
        )}
      </details>
      <Portfolio items={me.portfolio} edit />
      <Form
        cls="panel"
        submit={async (b, f) =>
          run("profile", {
            ...b,
            categories: new FormData(f).getAll("categories"),
            available: !!b.available,
            remote: !!b.remote,
            alerts: !!b.alerts,
            emailAlerts: !!b.emailAlerts,
            image: await read(b.image),
          })
        }
      >
        {mailReady && me.emailConfirmed && (
          <label>
            <input
              name="emailAlerts"
              type="checkbox"
              defaultChecked={me.emailAlerts}
            />
            Email me about account activity
          </label>
        )}
        <F n="username" t="Public name" v={me.username} />
        <F n="city" t="City" v={me.city} />
        <F
          n="area"
          t="Public service suburb · optional"
          v={me.area}
          optional
          maxLength={60}
        />
        <Upload n="image" t="Profile photo" />
        <F
          n="description"
          t="About your work"
          type="area"
          v={me.description}
          optional
        />
        <F
          n="skills"
          t="Skills, comma separated"
          v={me.skills.join(", ")}
          optional
        />
        <fieldset>
          <legend>Services you provide</legend>
          <div className="row">
            {categories.map((c) => (
              <label key={c}>
                <input
                  type="checkbox"
                  name="categories"
                  value={c}
                  defaultChecked={me.categories.includes(c)}
                />
                {c}
              </label>
            ))}
          </div>
        </fieldset>
        {[
          ["available", "Available for new work"],
          ["remote", "Accept remote projects"],
          ["alerts", "Notify me about matching briefs"],
        ].map(([k, t]) => (
          <label key={k}>
            <input type="checkbox" name={k} defaultChecked={me[k]} />
            {t}
          </label>
        ))}
        <small>
          Your public profile includes your name, photo, bio, city,
          availability, categories and skills. Your email is private.
        </small>
      </Form>
      <details>
        <summary>Change password</summary>
        <Form
          button="Change password"
          submit={async (b, f) => {
            if (await run("password", b, null, "Password changed")) f.reset();
          }}
        >
          <F n="password" type="password" t="Current password" />
          <F n="next" type="password" t="New password" minLength={10} />
        </Form>
      </details>
      <br />
      {vapid && "PushManager" in window ? (
        <button className="btn" onClick={toggle}>
          {device ? "Disable" : "Enable"} device notifications
        </button>
      ) : (
        <p>
          In-app notifications enabled. Device notifications require a supported
          browser and configured server keys.
        </p>
      )}
    </section>
  );
}
function Messages() {
  const { id } = useParams(),
    { me, messages, who, run } = useApp(),
    others = [
      ...new Set(
        [
          id,
          ...messages
            .slice()
            .reverse()
            .map((m) => m.thread.split(":").find((x) => x !== me._id)),
        ].filter(Boolean),
      ),
    ];
  return (
    <section>
      <h1>Messages</h1>
      <div className="chat">
        <div>
          {others.length ? (
            others.map((x) => (
              <L key={x} className="line" to={"/messages/" + x}>
                {who(x).username}
                <ChevronRight size={15} />
              </L>
            ))
          ) : (
            <Empty>Message a provider from a service page.</Empty>
          )}
        </div>
        {id && (
          <div className="panel">
            <h3>{who(id).username}</h3>
            <Block id={id} />
            <div className="history">
              {messages
                .filter((m) => m.thread.split(":").includes(id))
                .slice()
                .reverse()
                .map((m) => (
                  <p key={m._id} className={m.userID === me._id ? "mine" : ""}>
                    {m.description}
                    <br />
                    <small>{time(m.createdAt)}</small>
                  </p>
                ))}
            </div>
            <Form
              button="Send message"
              submit={async (b, f) => {
                if (await run("message", { to: id, text: b.text }, null, ""))
                  f.reset();
              }}
            >
              <F n="text" t="Message" maxLength={2000} />
            </Form>
            <Report target={"person/" + id} />
          </div>
        )}
      </div>
    </section>
  );
}
function Alerts() {
  const { run, notices } = useApp();
  return (
    <section className="narrow">
      <div className="split">
        <h1>Alerts</h1>
        <button onClick={() => run("seen")}>Mark all read</button>
      </div>
      {notices.length ? (
        notices.map((n) => (
          <L className="line" key={n._id} to={n.path}>
            {!n.seen && "● "}
            {n.text}
            <small>{day(n.createdAt)}</small>
          </L>
        ))
      ) : (
        <Empty>No updates yet.</Empty>
      )}
    </section>
  );
}
function Admin() {
  const { admin, reports, run, users, staff } = useApp();
  if (!admin) return <Empty />;
  return (
    <section>
      <h1>Moderation</h1>
      <Stats
        items={[
          ["Accounts enabled", users.length],
          ["Completed orders", staff.completed + " / " + staff.orders],
          ["Open reports", reports.length],
        ]}
      />
      <details>
        <summary>Profile review requests ({staff.verification.length})</summary>
        {staff.verification.map((u) => (
          <div className="row event" key={u._id}>
            <L to={"/person/" + u._id}>{u.username}</L>
            <button
              onClick={() => run("admin", { action: "verify", id: u._id })}
            >
              Mark checked
            </button>
            <button
              onClick={() => run("admin", { action: "unverify", id: u._id })}
            >
              Decline
            </button>
          </div>
        ))}
      </details>
      <details>
        <summary>
          Provider fees ({staff.fees.filter((f) => !f.settledAt).length}{" "}
          outstanding)
        </summary>
        {staff.fees.map((f) => (
          <div className="event" key={f._id}>
            <small>Order {f._id}</small>
            <div className="row">
              <L to={"/person/" + f.sellerID}>
                {users.find((u) => u._id === f.sellerID)?.username ||
                  f.sellerID}
              </L>
              {money(f.amount)}
              {f.settledAt ? (
                "Received " + day(f.settledAt)
              ) : (
                <button
                  onClick={() =>
                    confirm("Have you received this provider fee?") &&
                    run("admin", { action: "settle", id: f._id })
                  }
                >
                  Confirm receipt
                </button>
              )}
            </div>
          </div>
        ))}
      </details>
      <details>
        <summary>Action history</summary>
        {staff.audit.map((a) => (
          <p key={a._id}>
            {day(a.createdAt)} · {a.action} · {a.target}
          </p>
        ))}
      </details>
      {staff.hidden.map((l) => (
        <p key={l._id}>
          {l.title}{" "}
          <button onClick={() => run("admin", { action: "unhide", id: l._id })}>
            Restore paused listing
          </button>
        </p>
      ))}
      {staff.suspended.map((u) => (
        <p key={u._id}>
          {u.username}{" "}
          <button
            onClick={() => run("admin", { action: "restore", id: u._id })}
          >
            Restore account
          </button>
        </p>
      ))}
      <h2>Reports</h2>
      {reports.map((r) => (
        <div key={r._id} className="panel">
          <p>
            {r.target.startsWith("order/") ? (
              r.target
            ) : (
              <L to={"/" + r.target}>{r.target}</L>
            )}{" "}
            · {r.reason} · Reporter {r.user}
          </p>
          <div className="row">
            {" "}
            {staff.disputes
              .filter((o) => r.target === "order/" + o._id)
              .map((o) => (
                <p key={o._id} className="pre">
                  {o.title} · {money(o.price)}
                  <br />
                  {o.scope}
                </p>
              ))}
            {r.target.startsWith("order/") ? (
              <Form
                button="Resolve dispute"
                submit={(b) =>
                  run("admin", {
                    action: "resolve",
                    id: r._id,
                    text: b.text,
                    cancel: b.outcome === "Cancel",
                  })
                }
              >
                <F n="text" t="Decision and reason" minLength={5} />
                <F
                  n="outcome"
                  t="Agreed outcome"
                  options={["Resume", "Cancel"]}
                />
              </Form>
            ) : (
              <button
                onClick={() => run("admin", { action: "resolve", id: r._id })}
              >
                Close report
              </button>
            )}
            {r.target.startsWith("item/") && (
              <button
                onClick={() =>
                  run("admin", { action: "hide", id: r.target.split("/")[1] })
                }
              >
                Hide listing
              </button>
            )}
          </div>
        </div>
      ))}
      {users.map((u) => (
        <div className="line" key={u._id}>
          {u.username} · {u._id}
          <button
            onClick={() =>
              run("admin", {
                action: u.verified ? "unverify" : "verify",
                id: u._id,
              })
            }
          >
            {u.verified ? "Remove badge" : "Mark checked"}
          </button>
          <button
            onClick={() =>
              confirm("Suspend user?") &&
              run("admin", { action: "suspend", id: u._id })
            }
          >
            Suspend
          </button>
        </div>
      ))}
    </section>
  );
}
createRoot(document.getElementById("root")).render(
  <QueryClientProvider client={client}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </QueryClientProvider>,
);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(console.error);
function Access() {
  const { type } = useParams(),
    { loc, run, mailReady, me } = useApp(),
    key = loc.hash.slice(1);
  if (!mailReady)
    return <Empty>Email delivery is unavailable on this server.</Empty>;
  return (
    <section className="panel narrow">
      <h2>{type === "verify" ? "Confirm your email" : "Reset password"}</h2>
      {!key ? (
        <Form
          button="Request reset link"
          submit={(b) =>
            run(
              "mail",
              { ...b, type: "reset" },
              null,
              "If registered, your address will receive a private link.",
            )
          }
        >
          <F t="Account email" n="email" type="email" />
        </Form>
      ) : (
        <Form
          button={type === "verify" ? "Confirm email" : "Save new password"}
          submit={(b) =>
            run(
              "access",
              { ...b, token: key, type },
              type === "verify" && me ? "/profile" : "/login",
              type === "verify"
                ? "Email confirmed"
                : "Password changed. Sign in again.",
            )
          }
        >
          {type === "reset" && (
            <F t="New password" n="password" type="password" minLength={10} />
          )}
        </Form>
      )}
      <L to="/login">Return to sign in</L>
    </section>
  );
}
function Portfolio({ items = [], edit = false }) {
  const { run } = useApp();
  if (!items.length && !edit) return null;
  return (
    <>
      <h2>Portfolio</h2>
      <div className={edit ? "duo" : "cards"}>
        {items.map((i) => (
          <article key={i._id}>
            <a target="_blank" rel="noreferrer" href={pic(i.image)}>
              <img className="cover" src={pic(i.image)} alt={i.title} />
            </a>
            <div className="pad">
              <b>{i.title}</b>
              <p>{i.description}</p>
              {edit && (
                <button onClick={() => run("portfolio", { remove: i._id })}>
                  Remove
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {edit && items.length < 8 && (
        <details>
          <summary>Add a portfolio piece</summary>
          <Form
            button="Publish work"
            submit={async (b, f) => {
              if (await run("portfolio", { ...b, image: await read(b.image) }))
                f.reset();
            }}
          >
            <F n="title" t="Project title" />
            <F n="description" t="Your contribution" maxLength={320} />
            <label>
              Public image · up to 5 MB
              <input
                required
                type="file"
                accept="image/png,image/jpeg,image/webp"
                name="image"
              />
            </label>
          </Form>
        </details>
      )}
    </>
  );
}
function Block({ id }) {
  const { me, run } = useApp();
  if (!me || me._id === id) return null;
  const on = me.blocked.includes(id);
  return (
    <button
      onClick={() =>
        run(
          "block",
          { id, block: !on },
          null,
          on ? "Unblocked" : "New messages and orders blocked",
        )
      }
    >
      {on ? "Unblock" : "Block user"}
    </button>
  );
}
function Stats({ items }) {
  return (
    <div className="trio stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <h2>{value}</h2>
        </div>
      ))}
    </div>
  );
}
function Payments() {
  const { orders, who, me } = useApp();
  const confirmed = orders.filter((o) =>
    ["Both confirmed", "Paynow confirmed"].includes(o.paid),
  );
  const total = (arr) => money(arr.reduce((n, o) => n + o.price, 0));
  const selling = (o) => o.sellerID === me._id;
  function download() {
    const csv = [
      [
        "Order",
        "Created",
        "Role",
        "USD",
        "Work status",
        "Payment record",
        "Provider fee USD",
        "Fee received",
        "Buyer reported",
        "Provider confirmed",
      ],
      ...orders.map((o) => [
        o._id,
        o.createdAt,
        selling(o) ? "Provider" : "Client",
        o.price,
        o.status,
        o.paid,
        selling(o) && o.status === "Completed"
          ? (o.price * o.commission) / 100
          : 0,
        selling(o) ? o.settledAt || "" : "",
        ...["Payment sent", "Receipt confirmed"].map(
          (a) => o.history.find((h) => h.action === a)?.at || "",
        ),
      ]),
    ]
      .map((r) => r.join(","))
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "BasaBloom-payments.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <section>
      <L to="/work">← Workspace</L>
      <div className="split">
        <h1>Payment records</h1>
        <button onClick={download}>
          <Download size={18} />
          Export CSV
        </button>
      </div>
      <Stats
        items={[
          ["Confirmed received", total(confirmed.filter(selling))],
          ["Confirmed sent", total(confirmed.filter((o) => !selling(o)))],
          [
            "Awaiting receipt",
            orders.filter((o) => o.paid === "Buyer reported").length,
          ],
        ]}
      />
      <p>
        Totals include Paynow confirmations and direct payments confirmed by
        both parties. Check any disputed orders individually.
      </p>
      {orders.map((o) => (
        <L to={"/order/" + o._id} className="line" key={o._id}>
          <div>
            <small>
              {selling(o)
                ? "From " + who(o.buyerID).username
                : "To " + who(o.sellerID).username}{" "}
              · {day(o.createdAt)}
            </small>
            <h3>{o.title}</h3>
            <small>
              {o.status} · {o.paid}
            </small>
          </div>
          {money(o.price)}
        </L>
      ))}
    </section>
  );
}
function Guide() {
  return (
    <section className="narrow">
      <h1>How BasaBloom works</h1>
      <h2>Buying a service</h2>
      <p>
        Browse packages, compare portfolios and agree on requirements. For
        custom work, post a brief and compare proposals. An urgent request still
        needs your approval. Review the scope and price before accepting.
      </p>
      <h2>Selling your work</h2>
      <p>
        Set skills, availability and location in Profile. Add work you have
        permission to share. List up to three packages per service. Matches use
        your categories, work arrangement, city and overlapping skills. You can
        respond to any standard brief. Timed requests require a matching profile
        and availability.
      </p>
      <h2>Payments and safety</h2>
      <p>
        Clients pay providers directly. Configured providers can accept Paynow.
        Provider fees, when enabled, are shown before agreement and invoiced
        separately. There is no escrow. Never share PINs or passwords. Check
        your own account before confirming receipt. A checked profile means a
        manual review took place and does not guarantee delivery.
      </p>
      <p>
        Report suspicious listings from their details page. You can block new
        messages and orders. For an active order, raise a dispute and include
        what was agreed. Moderators can record an agreed resolution, resume or
        cancel work. Money already exchanged must be reconciled directly with
        the parties and payment provider.
      </p>
      <h2>Your information</h2>
      <p>
        Public profile information and published listings are visible to
        visitors. Recently viewed catalogue results can remain on devices
        offline for up to 24 hours. Keep contact and payment information out of
        public fields. Your email, messages and order history are stored on the
        server. Staff can see reported concerns and disputed order details. You
        can remove portfolio images, pause listings and change alert preferences
        from your workspace.
      </p>
      <L className="btn" to="/browse">
        Explore services
      </L>
    </section>
  );
}
