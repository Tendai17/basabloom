import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  lazy,
  Suspense,
  useLayoutEffect,
  useEffect,
  useState,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import {
  Home,
  Compass,
  Plus,
  BriefcaseBusiness,
  UserRound,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Search,
  Camera,
  Palette,
  Wrench,
  CodeXml,
  PenLine,
  GraduationCap,
  Brush,
  PartyPopper,
  ChartColumn,
  Store,
  FileText,
  Zap,
  ChevronRight,
  Bell,
  Sparkles,
  Bookmark,
  MapPin,
  Check,
  Download,
  MessageCircle,
  Clock,
} from "lucide-react";
import {
  categories,
  date,
  money,
  match,
  type Post,
  type Profile,
  type Terms,
  type Order,
  type Offer,
} from "./shared";
import "@fontsource-variable/manrope";
import "@fontsource-variable/dm-sans";
import "./style.css";
const Legacy = lazy(() => import("./legacy"));
type Person = {
  id: string;
  name: string;
  provider: Profile;
  available: string;
};
type State = {
  local: boolean;
  privateStage: boolean;
  now: number;
  me:
    | (Person & {
        email: string;
        verified: boolean;
        role: string;
        client: { area: string; type: string; preferences: string };
      })
    | null;
  people: Person[];
  posts: Post[];
  orders: (Order & { buyername: string; providername: string })[];
  offers: Offer[];
  reviews: { body: string; rating: number; subject: string }[];
  saved: string[];
  reviewed: string[];
  blocks: string[];
  notices: {
    id: string;
    path: string;
    body: string;
    seen: boolean;
    created: string;
  }[];
  sessions: { device: string; expires: string; current: boolean }[];
  reports: Report[];
};
type Report = { id: string; subject: string; body: string; decision: string };
type Data = Record<string, unknown>;
type Fields = Record<string, string>;
const cache = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchInterval: 20000 } },
});
async function api(path: string, body?: Data) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          body: JSON.stringify(body),
          headers: {
            "Content-Type": "application/json",
            "X-Basqo": "1",
            "Idempotency-Key": crypto.randomUUID(),
          },
        }
      : {},
  );
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => ({}))).error ||
        "Unable to connect. Try again.",
    );
  return res.json();
}
const C = createContext<{
  s: State;
  act: (p: string, d?: Data, to?: string) => Promise<boolean>;
  busy: boolean;
}>(null!);
const useApp = () => useContext(C);
const icons = [
  Camera,
  Palette,
  Wrench,
  CodeXml,
  PenLine,
  GraduationCap,
  Brush,
  PartyPopper,
  ChartColumn,
];
function Icon({ name }: { name: string }) {
  const i = categories.indexOf(name),
    I = icons[i] || FileText;
  return (
    <span className={"bubble tone" + (i % 4)}>
      <I />
    </span>
  );
}
function A({
  to,
  children,
  tone = "",
}: {
  to: string;
  children: ReactNode;
  tone?: string;
}) {
  return (
    <Link className={"btn " + tone} to={to}>
      {children}
    </Link>
  );
}
function Action({
  path,
  data,
  to,
  ask,
  children,
  tone = "outline",
}: {
  path: string;
  data?: Data;
  to?: string;
  ask?: string;
  children: ReactNode;
  tone?: string;
}) {
  const { act, busy } = useApp();
  return (
    <button
      type="button"
      disabled={busy}
      className={"btn " + tone}
      onClick={() => {
        if (!ask || confirm(ask)) void act(path, data, to);
      }}
    >
      {children}
    </button>
  );
}
function Field({
  name,
  label,
  type = "text",
  val,
  options,
  hint,
  optional,
  min,
  max,
}: {
  name: string;
  label: string;
  type?: string;
  val?: string | number;
  options?: string[];
  hint?: string;
  optional?: boolean;
  min?: number;
  max?: number;
}) {
  const attrs = {
    name,
    defaultValue: val,
    required: !optional,
    placeholder: hint,
  };
  return (
    <label>
      {label}
      {options ? (
        <select {...attrs}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : type === "area" ? (
        <textarea {...attrs} maxLength={6000} />
      ) : (
        <input
          {...attrs}
          min={min ?? (type === "number" ? 0.01 : undefined)}
          max={max}
          step={type === "number" ? (min === undefined ? 0.01 : 1) : undefined}
          type={type}
          minLength={type === "password" ? 10 : undefined}
          maxLength={type === "password" ? 128 : 160}
        />
      )}
    </label>
  );
}
function Form({
  children,
  label,
  submit,
  ask,
}: {
  children: ReactNode;
  label: string;
  submit: (v: Fields) => unknown;
  ask?: string;
}) {
  const { busy } = useApp();
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ask || confirm(ask))
          submit(Object.fromEntries(new FormData(e.currentTarget)) as Fields);
      }}
    >
      {children}
      <button disabled={busy} className="btn">
        {label}
        <ArrowRight />
      </button>
    </form>
  );
}
function Page({
  title,
  sub,
  children,
  wide = false,
}: {
  title: string;
  sub?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    document.title = title + " · Basqo";
  }, [title]);
  return (
    <section className={wide ? "page" : "page narrow"}>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
      {children}
    </section>
  );
}
function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
function Logo() {
  return (
    <Link className="logo" to="/">
      <svg viewBox="0 0 40 42" width="34" height="36" aria-hidden>
        <path
          d="M6 4v20a14 14 0 1 0 14-14"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          fill="none"
        />
        <path d="m14 27 6-9 6 5-6 9z" fill="currentColor" />
      </svg>
      basqo
    </Link>
  );
}
function Categories({ all = false }) {
  return (
    <div className="categories">
      {categories.slice(0, all ? undefined : 4).map((n) => (
        <Link
          key={n}
          to={"/services?category=" + encodeURIComponent(n)}
          className="card"
        >
          <div className="between">
            <Icon name={n} />
            <ArrowUpRight />
          </div>
          <h3>{n}</h3>
        </Link>
      ))}
    </div>
  );
}
const ways = [
  ["Book a service", "Pick a package and request a date.", "/services", Store],
  [
    "Compare proposals",
    "Post a brief and choose a provider.",
    "/jobs/new/standard",
    FileText,
  ],
  [
    "Find help today",
    "Get time-limited offers from available people.",
    "/jobs/new/quick",
    Zap,
  ],
] as const;
function Ways() {
  return (
    <div className="stack">
      {ways.map(([title, desc, to, I]) => (
        <Link className="card row" key={title} to={to}>
          <span className="bubble">
            <I />
          </span>
          <div className="grow">
            <h3>{title}</h3>
            <small>{desc}</small>
          </div>
          <ChevronRight />
        </Link>
      ))}
    </div>
  );
}
function Welcome() {
  const { s } = useApp();
  useEffect(() => {
    document.title = "Basqo · Find help. Find work.";
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      navigator.hardwareConcurrency < 4 ||
      (navigator as Navigator & { connection?: { saveData: boolean } })
        .connection?.saveData
    )
      return;
    const shift = () =>
      document.documentElement.style.setProperty(
        "--shift",
        Math.min(scrollY * 0.04, 12) + "px",
      );
    shift();
    window.addEventListener("scroll", shift, { passive: true });
    return () => window.removeEventListener("scroll", shift);
  }, []);
  const recent = s.posts.filter(
    (p) => p.kind === "service" && p.status === "open",
  );
  return (
    <>
      <section className="hero">
        <div className="pitch">
          <span className="over">Services across Zimbabwe</span>
          <h1>
            Find help.
            <br />
            <em>Find work.</em>
          </h1>
          <p>
            Book local talent or work remotely, from a quick repair to your next
            brand launch.
          </p>
          <form className="search" action="/services">
            <Search />
            <input
              name="q"
              aria-label="Search services by skill or town"
              placeholder="What do you need done?"
            />
            <button className="btn">
              Search <ArrowRight />
            </button>
          </form>
          <div className="actions">
            <A to="/jobs/new" tone="dark">
              <Plus /> Post a job
            </A>
            <A to="/jobs" tone="outline">
              <BriefcaseBusiness /> Find work
            </A>
          </div>
        </div>
        <div className="photo">
          <picture>
            <source media="(max-width:480px)" srcSet="/mobile.webp" />
            <img
              src="/studio.webp"
              alt="Photographer in a yellow jacket with her camera"
              fetchPriority="high"
            />
          </picture>
          <span className="spark">
            <Sparkles />
          </span>
          <Link className="tag row" to="/services?category=Photography">
            <Icon name="Photography" />
            <div>
              <strong>Photography</strong>
              <small>On site · Harare</small>
            </div>
          </Link>
        </div>
      </section>
      <div className="between">
        <h2>Explore services</h2>
        <Link className="more" to="/categories">
          <ArrowUpRight /> See all
        </Link>
      </div>
      <Categories />
      {recent.length > 0 && (
        <>
          <h2>Recent services</h2>
          <Cards posts={recent.slice(0, 4)} />
        </>
      )}
      <h2>Three ways to hire</h2>
      <Ways />
    </>
  );
}
function Cards({ posts }: { posts: Post[] }) {
  const {
    s: { me },
  } = useApp();
  return posts.length ? (
    <div className="grid">
      {posts.map((p) => {
        const t = p.terms,
          m =
            me?.provider &&
            p.kind !== "service" &&
            match(t, me.provider, +new Date(me.available) > Date.now());
        return (
          <Link
            className="card stack"
            key={p.id}
            to={(p.kind === "service" ? "/services/" : "/jobs/") + p.id}
          >
            <div className="between">
              <Icon name={t.category} />
              <span className="pill">
                {p.kind} · {p.status}
              </span>
            </div>
            <h3>{t.title}</h3>
            <small>
              {p.name} · {t.mode} · {t.area}
            </small>
            <p className="clip">{t.scope}</p>
            {m && (
              <small>
                {m.score}% match · {m.reasons.join(" · ")}
              </small>
            )}
            <div className="between">
              <strong>{money(t.cents)}</strong>
              <ArrowUpRight />
            </div>
          </Link>
        );
      })}
    </div>
  ) : (
    <Empty>No listings here yet.</Empty>
  );
}
function Browse({ jobs = false }: { jobs?: boolean }) {
  const { s } = useApp(),
    q = new URLSearchParams(location.search),
    get = (k: string) => q.get(k) || "",
    profile = s.me?.provider;
  const posts = s.posts.filter((p) => {
    const t = p.terms;
    return (
      p.status === "open" &&
      !p.target &&
      (jobs ? p.kind !== "service" : p.kind === "service") &&
      (!p.expires || Date.parse(p.expires) > Date.now()) &&
      [t.title, t.category, t.skills, t.area, t.scope, p.name]
        .join(" ")
        .toLowerCase()
        .includes(get("q").toLowerCase()) &&
      t.area.toLowerCase().includes(get("area").toLowerCase()) &&
      (!get("category") ||
        get("category") === "All categories" ||
        t.category === get("category")) &&
      (!get("max") || t.cents <= Number(get("max")) * 100) &&
      (!get("remote") || t.mode === "Remote") &&
      (!get("now") ||
        (jobs
          ? p.kind === "quick"
          : Date.parse(
              s.people.find((a) => a.id === p.owner)?.available || "",
            ) > Date.now()))
    );
  });
  if (jobs && profile && !get("recent"))
    posts.sort(
      (a, b) => match(b.terms, profile).score - match(a.terms, profile).score,
    );
  return (
    <Page
      wide
      title={jobs ? "Find work" : "Find services"}
      sub={
        jobs
          ? "Explore open jobs across Zimbabwe and remote opportunities."
          : "Compare scope, timing and prices before you book."
      }
    >
      <div className="actions">
        {jobs ? (
          <>
            <A to="/work">Provider dashboard</A>
            <A to="/me/services/new" tone="outline">
              List a service
            </A>
          </>
        ) : (
          <>
            <A to="/jobs/new">
              <Plus /> Post a job
            </A>
            <A tone="outline" to="/people">
              Browse providers
            </A>
          </>
        )}
      </div>
      <div className="split">
        <form className="card stack">
          <Field name="q" val={get("q")} label="Keyword or skill" optional />
          <Field
            name="area"
            val={get("area")}
            label="Town or area"
            hint="e.g. Mutare"
            optional
          />
          <Field
            name="category"
            label="Category"
            val={get("category")}
            options={["All categories", ...categories]}
          />
          <Field
            name="max"
            label="Maximum USD"
            val={get("max")}
            type="number"
            optional
          />
          {["remote", "now", ...(jobs ? ["recent"] : [])].map((k) => (
            <label className="row" key={k}>
              <input type="checkbox" name={k} defaultChecked={!!get(k)} />
              {k === "remote"
                ? "Remote only"
                : k === "now"
                  ? jobs
                    ? "Quick jobs"
                    : "Available now"
                  : "Newest first"}
            </label>
          ))}
          <button className="btn">Apply filters</button>
          <Link to={location.pathname}>Clear filters</Link>
        </form>
        <div>
          {posts.length ? (
            <Cards posts={posts} />
          ) : (
            <Empty>
              <h3>No {jobs ? "jobs" : "services"} found</h3>
              <p>
                Try another area or category, or{" "}
                {jobs ? "publish a service" : "post a job"}.
              </p>
              <A to={jobs ? "/me/services/new" : "/jobs/new"}>
                {jobs ? "List a service" : "Post a job"}
              </A>
            </Empty>
          )}
        </div>
      </div>
    </Page>
  );
}
function Auth({ mode }: { mode: string }) {
  const { s, act } = useApp(),
    [reset, set] = useState(false),
    join = mode === "join",
    verify = mode === "verify",
    recover = mode === "recover";
  const title = join
    ? "Join Basqo"
    : verify
      ? "Verify your email"
      : recover
        ? "Reset your password"
        : "Sign in";
  return (
    <Page
      title={title}
      sub={
        join
          ? "Hire and offer services with one free account."
          : verify
            ? s.local || s.privateStage
              ? "Private test environment. Use the preview code below with a test email."
              : "Check your inbox for your single-use code."
            : undefined
      }
    >
      <div className="card stack">
        {s.privateStage && (
          <small>
            Private staging · Use an alias ending in @example.org and a unique
            password. Codes appear here for practice only. No email is sent.
          </small>
        )}
        {s.local && (
          <small>
            Private preview · Use a test email and a unique test password. No
            mail is sent.
          </small>
        )}
        <Form
          label={
            verify ? "Verify" : recover && !reset ? "Send reset code" : title
          }
          submit={async (v) => {
            if (recover && !reset) {
              if (await act("auth/recover", v)) set(true);
              return;
            }
            await act(
              "auth/" + (reset ? "reset" : mode),
              v,
              join
                ? "/verify"
                : recover
                  ? "/login"
                  : sessionStorage.returnTo || "/account",
            );
          }}
        >
          {join && <Field label="Public display name" name="name" />}
          {verify || reset ? (
            <Field
              key={sessionStorage.testCode}
              label="One-time code"
              name="code"
              val={verify ? sessionStorage.testCode : ""}
            />
          ) : (
            <Field type="email" label="Email" name="email" />
          )}
          {!verify && (!recover || reset) && (
            <Field
              type="password"
              label="Password · 10 characters minimum"
              name="password"
            />
          )}
          {mode === "login" && (
            <details>
              <summary>Staff sign-in</summary>
              <Field name="otp" label="Authenticator code" optional />
            </details>
          )}
        </Form>
        {verify ? (
          <Action path="auth/resend">Resend code</Action>
        ) : recover ? (
          <>
            <p>
              {s.local
                ? "Email recovery is disabled in this private preview."
                : "If registered, check your email."}
            </p>
            <Link to="/login">Back to sign in</Link>
          </>
        ) : join ? (
          <Link to="/login">Already registered? Sign in</Link>
        ) : (
          <>
            {!s.privateStage && <Link to="/recover">Forgot password?</Link>}
            <Link to="/join">Create an account</Link>
          </>
        )}
      </div>
    </Page>
  );
}
function Setup({ provider }: { provider: boolean }) {
  const {
      s: { me },
      act,
    } = useApp(),
    p = me?.provider,
    c = me?.client;
  return (
    <Page
      title={provider ? "Provider profile" : "Hiring profile"}
      sub={
        provider
          ? "These details are public. Leave out contact details and exact addresses."
          : "Your preferences are private."
      }
    >
      <div className="card">
        <Form
          label="Save profile"
          submit={(v) =>
            act(
              provider ? "profile/provider" : "profile/client",
              v,
              sessionStorage.returnTo || (provider ? "/work" : "/hire"),
            )
          }
        >
          <Field
            name="area"
            label={
              provider ? "Service areas, separated by commas" : "Town or area"
            }
            val={provider ? p?.area : c?.area}
          />
          {provider ? (
            <>
              <Field
                name="mode"
                label="How you work"
                options={["Both", "Remote", "On-site"]}
                val={p?.mode}
              />
              <Field
                name="category"
                label="Category"
                options={categories}
                val={p?.category}
              />
              <Field
                name="skills"
                label="Skills and synonyms, comma-separated"
                val={p?.skills}
              />
              <Field
                name="bio"
                label="About your work"
                type="area"
                val={p?.bio}
              />
              <Field
                name="rate"
                type="number"
                label="Starting rate in USD"
                val={p && p.rate / 100}
              />
              <Field name="languages" label="Languages" val={p?.languages} />
              <Field name="schedule" label="Usual schedule" val={p?.schedule} />
              <Field
                name="portfolio"
                label="Portfolio highlights (optional)"
                type="area"
                optional
                val={p?.portfolio}
              />
            </>
          ) : (
            <>
              <Field
                name="type"
                label="Hiring as"
                options={["Individual", "Business"]}
                val={c?.type}
              />
              <Field
                name="preferences"
                label="Communication preferences (optional)"
                type="area"
                optional
                val={c?.preferences}
              />
            </>
          )}
        </Form>
      </div>
    </Page>
  );
}
const iso = (s: string) => (s ? new Date(s + ":00+02:00").toISOString() : "");
const localDate = (s?: string) =>
  s ? new Date(Date.parse(s) + 7200000).toISOString().slice(0, 16) : "";
function Editor({ kind, post }: { kind: string; post?: Post }) {
  const { act, s } = useApp(),
    t = post?.terms,
    service = kind === "service",
    quick = kind === "quick";
  const [review, set] = useState<Fields>(),
    [count, setCount] = useState(t?.packages?.length || 0);
  const save = (v: Fields, draft: boolean) =>
    act(
      service ? "services" : "jobs",
      {
        ...v,
        id: post?.id,
        version: post?.version,
        kind,
        draft,
        start: iso(v.start),
        expires: iso(v.expires),
        packages: Array.from({ length: count }, (_, i) => ({
          title: v["title" + i],
          scope: v["scope" + i],
          cents: v["cents" + i],
        })),
      },
      (service ? "/services/" : "/jobs/") + ":id",
    );
  return (
    <Page
      title={
        review
          ? "Review your listing"
          : service
            ? "List a service"
            : quick
              ? "Find help today"
              : "Post a standard job"
      }
      sub="Use general areas only. Keep phone numbers, addresses and private details out of listings."
    >
      <div hidden={!!review}>
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            const v = Object.fromEntries(
              new FormData(e.currentTarget),
            ) as Fields;
            if ((e.nativeEvent as SubmitEvent).submitter?.id === "draft")
              void save(v, true);
            else {
              set(v);
              window.scrollTo(0, 0);
            }
          }}
        >
          <Field
            name="title"
            label="Title"
            val={t?.title}
            hint="e.g. Café menu photography"
          />
          <Field
            name="category"
            label="Category"
            options={[...categories, "Other"]}
            val={t?.category || s.me?.provider?.category}
          />
          <Field
            name="scope"
            label="Scope and deliverables"
            type="area"
            val={t?.scope}
          />
          <button
            type="button"
            className="more"
            onClick={(e) => {
              const field = e.currentTarget.form!.elements.namedItem(
                "scope",
              ) as HTMLTextAreaElement;
              field.value += "\nGoal: \nDeliverables: \nWhat’s included: ";
              field.focus();
            }}
          >
            <Sparkles /> Add writing prompts
          </button>
          <Field
            name="skills"
            label="Skills, separated by commas (optional)"
            optional
            val={t?.skills}
          />
          <div className="grid">
            <Field
              name="mode"
              label="Location"
              options={["On-site", "Remote"]}
              val={t?.mode}
            />
            <Field
              name="area"
              label="Area or Remote"
              val={t?.area || s.me?.client?.area}
            />
          </div>
          {!service && (
            <>
              <Field
                name="start"
                label={"Start · CAT" + (quick ? "" : " (optional)")}
                type="datetime-local"
                optional={!quick}
                val={localDate(t?.start)}
              />
              {quick && (
                <Field
                  name="expires"
                  label="Respond by · CAT (within 24 hours)"
                  type="datetime-local"
                  val={localDate(post?.expires)}
                />
              )}
              <Field
                name="duration"
                label="Duration in minutes"
                type="number"
                min={5}
                max={43200}
                val={t?.duration || 60}
              />
              <Field
                name="flexibility"
                optional
                label="Timing flexibility (optional)"
                val={t?.flexibility}
              />
            </>
          )}
          <Field
            name="delivery"
            label="Delivery deadline or turnaround"
            val={t?.delivery}
          />
          <Field
            name="cents"
            type="number"
            label={
              service
                ? "Base package price · USD"
                : quick
                  ? "Offer · USD"
                  : "Budget · USD"
            }
            val={t && t.cents / 100}
          />
          <Field
            name="revisions"
            type="number"
            min={0}
            max={20}
            label="Included revisions"
            val={t?.revisions ?? 1}
          />
          <Field
            name="exclusions"
            label="Exclusions (optional)"
            optional
            val={t?.exclusions}
          />
          {service && (
            <>
              {Array.from({ length: count }, (_, i) => (
                <fieldset className="stack" key={i}>
                  <legend>Package {i + 2}</legend>
                  <Field
                    name={"title" + i}
                    label="Package title"
                    val={t?.packages?.[i]?.title}
                  />
                  <Field
                    name={"scope" + i}
                    label="Scope"
                    type="area"
                    val={t?.packages?.[i]?.scope}
                  />
                  <Field
                    name={"cents" + i}
                    label="Price · USD"
                    type="number"
                    val={t?.packages?.[i] && t.packages[i].cents / 100}
                  />
                </fieldset>
              ))}
              <div className="actions">
                {count < 2 && (
                  <button type="button" onClick={() => setCount(count + 1)}>
                    + Add package
                  </button>
                )}
                {count > 0 && (
                  <button type="button" onClick={() => setCount(count - 1)}>
                    Remove last package
                  </button>
                )}
              </div>
            </>
          )}
          <div className="actions">
            <button className="btn">
              Preview <ArrowRight />
            </button>
            <button id="draft" className="btn outline">
              Save draft
            </button>
          </div>
        </form>
      </div>
      {review && (
        <div className="card stack">
          {Object.entries(review)
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <small>{k.replace("cents", "Price in USD")}</small>
                <strong>{v}</strong>
              </div>
            ))}
          <Fees />
          <button className="btn" onClick={() => void save(review, false)}>
            Confirm and publish
          </button>
          <button onClick={() => set(undefined)}>Edit</button>
        </div>
      )}
    </Page>
  );
}
function Fees() {
  return (
    <small>
      Basqo fee USD 0.00 · Settle directly with each other. Basqo holds no
      funds.
    </small>
  );
}
function Summary({ t }: { t: Terms }) {
  return (
    <div className="stack">
      <div className="between">
        <span className="pill">{t.category}</span>
        <h3>{money(t.cents)}</h3>
      </div>
      <p>{t.scope}</p>
      {t.proposal && t.proposal !== t.scope && (
        <p>
          <b>Agreed proposal</b>
          <br />
          {t.proposal}
        </p>
      )}
      <small>
        <MapPin /> {t.mode} · {t.area}
      </small>
      {t.start && (
        <small>
          <Clock /> {date(t.start)} · {t.duration} min
        </small>
      )}
      {t.flexibility && <p>{t.flexibility}</p>}
      <strong>Delivery · {t.delivery}</strong>
      <small>
        {t.revisions} revisions {t.eta && " · ETA " + t.eta}
      </small>
      {t.skills && <small>Skills · {t.skills}</small>}
      {t.exclusions && <small>Excluded · {t.exclusions}</small>}
      <Fees />
    </div>
  );
}
function PDF({ id }: { id: string }) {
  return (
    <a className="more" href={"/api/exports/" + id}>
      <Download /> Download PDF
    </a>
  );
}
function Reviews({ uid }: { uid: string }) {
  const list = useApp().s.reviews.filter((x) => x.subject === uid);
  return (
    <>
      <h3>Completed work reviews</h3>
      {list.length ? (
        list.map((r, i) => (
          <p key={i}>
            {r.rating}/5 · {r.body}
          </p>
        ))
      ) : (
        <small>No reviews yet</small>
      )}
    </>
  );
}
function ReportForm({ subject }: { subject: string }) {
  const { act } = useApp();
  return (
    <details>
      <summary>Report or request support</summary>
      <Form
        label="Send to support"
        submit={(v) => act("report", { subject, ...v }, "/account")}
      >
        <Field name="body" type="area" label="Describe the issue" />
      </Form>
    </details>
  );
}
function Timer({ expires }: { expires: string }) {
  const { s } = useApp();
  const [left, set] = useState(0);
  useEffect(() => {
    const start = performance.now(),
      tick = () =>
        set(
          Math.ceil(
            (Date.parse(expires) - s.now - performance.now() + start) / 1000,
          ),
        );
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expires, s.now]);
  return (
    <div className="pill pulse">
      {left > 0
        ? Math.floor(left / 60) + "m " + (left % 60) + "s left"
        : "Response time ended"}
    </div>
  );
}
function Listing({ p }: { p: Post }) {
  const { s, act } = useApp(),
    { me } = s,
    t = p.terms,
    own = me?.id === p.owner,
    service = p.kind === "service",
    quick = p.kind === "quick",
    request = p.kind === "request",
    open = p.status === "open" && (!p.expires || Date.parse(p.expires) > s.now),
    order = s.orders.find((x) => x.post === p.id),
    offers = s.offers.filter((o) => o.post === p.id),
    mine = offers.find((o) => o.provider === me?.id && o.status === "pending");
  const [index, choose] = useState(0),
    [quote, setQuote] = useState(false);
  const data = { post: p.id, version: p.version },
    pkg = [t, ...(t.packages || [])][index] || t;
  const manage = (status: string, label: string) => (
    <Action
      path="status"
      data={{ id: p.id, version: p.version, status }}
      ask={
        status === "open"
          ? "Publish these terms?"
          : "This voids pending proposals. Continue?"
      }
    >
      {label}
    </Action>
  );
  return (
    <Page wide title={t.title} sub={p.name + " · " + p.kind + " · " + p.status}>
      <div className="split even">
        <div className="card stack">
          <Summary t={t} />
          {quick && <Timer expires={p.expires} />}
          {service && (
            <>
              <Link to={"/people/" + p.owner}>View provider profile</Link>
              <Reviews uid={p.owner} />
            </>
          )}
          {me && (
            <div className="actions">
              {(own || p.target) && <PDF id={p.id} />}
              {!own && (
                <Action path="saved" data={{ id: p.id }}>
                  <Bookmark />
                  {s.saved.includes(p.id) ? "Unsave" : "Save"}
                </Action>
              )}
            </div>
          )}
          {me && !own && <ReportForm subject={p.id} />}
        </div>
        <div className="stack">
          {order ? (
            <A to={"/orders/" + order.id}>
              Open workspace <ArrowRight />
            </A>
          ) : own ? (
            <div className="card stack">
              <h3>Manage {service ? "service" : "job"}</h3>
              {!p.target && !["closed", "filled"].includes(p.status) && (
                <>
                  <A to={location.pathname + "/edit"} tone="outline">
                    Edit terms
                  </A>
                  {open
                    ? manage("paused", "Pause")
                    : p.status !== "expired" && manage("open", "Publish")}
                  {quick && manage("convert", "Convert to standard")}
                </>
              )}
              {!["closed", "filled"].includes(p.status) &&
                manage("closed", "Close")}
              {p.status === "closed" && !p.target && (
                <A to={location.pathname + "/repost"}>Repost</A>
              )}
              {open && p.kind === "standard" && (
                <Link to={"/people?job=" + p.id}>Invite providers</Link>
              )}
              {!service && <h3>{p.responses} pending proposals</h3>}
              {open && !service && !p.responses && (
                <small>
                  Waiting for responses. You can edit the brief or try another
                  delivery time.
                </small>
              )}
            </div>
          ) : !open ? (
            <Empty>This listing is {p.status}.</Empty>
          ) : !me ? (
            <Gate />
          ) : !me.verified ? (
            <A to="/verify">Verify email</A>
          ) : service ? (
            !me.client ? (
              <Gate role="client" />
            ) : (
              <div className="card stack">
                <h3>Choose a package</h3>
                {[t, ...(t.packages || [])].map((v, i) => (
                  <button
                    key={i}
                    className={"option " + (i === index ? "selected" : "")}
                    onClick={() => choose(i)}
                  >
                    {v.title} · {money(v.cents)}
                    <small>{v.scope}</small>
                  </button>
                ))}
                <label className="row">
                  <input
                    type="checkbox"
                    checked={quote}
                    onChange={() => setQuote(!quote)}
                  />{" "}
                  Ask for a custom quote instead
                </label>
                <Form
                  label={
                    quote ? "Send inquiry" : "Request for " + money(pkg.cents)
                  }
                  ask={
                    quote
                      ? undefined
                      : "Send booking request? The provider must confirm."
                  }
                  submit={(v) =>
                    act(
                      "requests",
                      {
                        ...v,
                        start: iso(v.start),
                        quote,
                        index,
                        id: p.id,
                        version: p.version,
                      },
                      "/jobs/:id",
                    )
                  }
                >
                  <Field
                    name="start"
                    type="datetime-local"
                    label="Preferred start · CAT"
                  />
                  <Field name="body" type="area" label="Project details" />
                </Form>
              </div>
            )
          ) : !me.provider ? (
            <Gate role="provider" />
          ) : request ? (
            <div className="card stack">
              <Action
                tone=""
                path="offers"
                data={data}
                to="/orders/:id"
                ask="Confirm this package and start an agreement?"
              >
                Confirm package
              </Action>
            </div>
          ) : (
            <div className="card stack">
              <h3>
                {mine
                  ? "Update proposal"
                  : quick
                    ? "Respond now"
                    : "Send a proposal"}
              </h3>
              {quick && <Link to="/work">Manage availability</Link>}
              <Form
                label={mine ? "Replace proposal" : "Send offer"}
                submit={(v) => act("offers", { ...data, ...v }, "/work")}
              >
                <Field
                  name="cents"
                  label="Your price · USD"
                  type="number"
                  val={(mine?.cents || t.cents) / 100}
                />
                <Field
                  name="delivery"
                  label="Delivery date or turnaround"
                  val={mine?.delivery || t.delivery}
                />
                {quick && <Field name="eta" label="Arrival time" />}
                <Field
                  name="scope"
                  type="area"
                  label="Scope and note"
                  val={mine?.scope}
                />
                <Fees />
                <small>
                  {quick ? "Valid until job deadline" : "Valid for 7 days"}
                </small>
              </Form>
              {!mine && (
                <Action path="pass" data={data} to="/jobs">
                  Pass
                </Action>
              )}
            </div>
          )}
          {offers.map((o) => (
            <div className="card stack arrival" key={o.id}>
              <Link to={"/people/" + o.provider}>{o.name}</Link>
              <strong>
                {o.status} {o.cents ? money(o.cents) : ""}
              </strong>
              <p>{o.scope}</p>
              <small>
                {o.delivery} {o.eta}
              </small>
              {o.expires && <small>Valid until {date(o.expires)}</small>}
              {o.cents && <PDF id={o.id} />}
              {open &&
                o.status === "pending" &&
                (own ? (
                  <>
                    <Reviews uid={o.provider} />
                    <Action
                      path="accept"
                      tone=""
                      ask={
                        "Hire " +
                        o.name +
                        " for " +
                        money(o.cents) +
                        "? Other offers will close."
                      }
                      data={{ ...data, id: o.id }}
                      to="/orders/:id"
                    >
                      Confirm hire
                    </Action>
                    <Action path="decline" data={{ ...data, id: o.id }}>
                      Decline
                    </Action>
                  </>
                ) : (
                  <Action path="withdraw" data={{ ...data, id: o.id }}>
                    Withdraw
                  </Action>
                ))}
            </div>
          ))}
        </div>
      </div>
      {p.target && !order && <Chat post={p.id} />}
    </Page>
  );
}
function Attachment({ set }: { set: (v: string) => void }) {
  return useApp().s.local ? (
    <label>
      Optional image · up to 2 MB
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          set("");
          if (!file) return;
          if (file.size > 2000000) {
            e.target.value = "";
            alert("Use an image under 2 MB.");
            return;
          }
          const r = new FileReader();
          r.onload = () => set(String(r.result).split(",")[1]);
          r.readAsDataURL(file);
        }}
      />
    </label>
  ) : null;
}
function Chat({ post }: { post: string }) {
  const { act, s } = useApp(),
    [image, set] = useState(""),
    [key, update] = useState(0);
  const { data, error } = useQuery<
    {
      id: string;
      name: string;
      body: string;
      created: string;
      kind: string;
      file: string;
      sender: string;
    }[]
  >({
    queryKey: ["messages", post],
    queryFn: () => api("messages/" + post),
    refetchInterval: 6000,
  });
  return (
    <div className="card stack">
      <h3>
        <MessageCircle /> Private conversation
      </h3>
      {error && <small>Unable to load messages.</small>}
      {data?.map((m) => (
        <div
          className={"message " + (m.sender === s.me?.id ? "mine" : "")}
          key={m.id}
        >
          <strong>
            {m.name} · {m.kind}
          </strong>
          <p>{m.body}</p>
          {m.file && (
            <a target="_blank" rel="noreferrer" href={"/api/files/" + m.file}>
              View image
            </a>
          )}
          <small>{date(m.created)}</small>
        </div>
      ))}
      <Form
        key={key}
        label="Send message"
        submit={async (v) => {
          if (await act("messages", { post, ...v, image })) {
            update(key + 1);
            set("");
          }
        }}
      >
        <Field name="body" label="Message" type="area" />
        <Attachment set={set} />
      </Form>
    </div>
  );
}
function Workspace({ o }: { o: State["orders"][number] }) {
  const { act, s } = useApp(),
    buyer = o.buyer === s.me?.id,
    id = o.id,
    [image, set] = useState(""),
    closed = ["cancelled", "completed", "disputed"].includes(o.status);
  function action(k: string, label: string, path = "orders") {
    return (
      <Action path={path} data={{ id, action: k }} ask={label + "?"} tone="">
        {label}
      </Action>
    );
  }
  function note(k: string, label: string) {
    return (
      <details key={k}>
        <summary>{label}</summary>
        <Form
          label={label}
          submit={(v) => act("orders", { id, action: k, ...v, image })}
        >
          <Field name="body" type="area" label="Details" />
          {k === "deliver" && <Attachment set={set} />}
        </Form>
      </details>
    );
  }
  return (
    <Page
      wide
      title={o.terms.title}
      sub={o.buyername + " and " + o.providername + " · " + date(o.created)}
    >
      <div className="split even">
        <div className="stack">
          <section className="card stack">
            <span className="pill">{o.status}</span>
            <Summary t={o.terms} />
            <PDF id={id} />
            {!buyer && o.status === "agreed" && action("start", "Start work")}
            {!buyer &&
              ["active", "revision requested"].includes(o.status) &&
              note("deliver", "Submit delivery")}
            {buyer && ["delivered", "redelivered"].includes(o.status) && (
              <>
                {action("approve", "Approve completion")}
                {o.revisions < o.terms.revisions &&
                  note("revise", "Request revision")}
              </>
            )}
            {!closed && (
              <>
                {o.cancel_by ? (
                  <>
                    <small>Cancellation requested</small>
                    {o.cancel_by !== s.me?.id &&
                      action("agree cancellation", "Agree to cancel")}
                    {action("keep working", "Keep working")}
                  </>
                ) : (
                  note("cancel", "Request cancellation")
                )}
                {note("dispute", "Open dispute")}
              </>
            )}
            {o.status === "completed" && !s.reviewed.includes(id) && (
              <Form
                label="Publish review"
                submit={(v) => act("reviews", { id, action: "review", ...v })}
              >
                <Field
                  name="rating"
                  label="Stars"
                  options={["5", "4", "3", "2", "1"]}
                />
                <Field name="body" type="area" label="Public review" />
              </Form>
            )}
            <ReportForm subject={id} />
          </section>
          {o.status !== "cancelled" && (
            <section className="card stack">
              <h3>Direct payment</h3>
              <strong>{o.payment} · self-reported</strong>
              <small>
                These reports do not transfer money or verify a payment.
              </small>
              {buyer &&
                o.payment === "unpaid" &&
                action("report", "Report payment sent", "payments")}
              {!buyer &&
                o.payment === "buyer reported" &&
                action("confirm", "Confirm receipt", "payments")}
              {["buyer reported", "both confirmed"].includes(o.payment) &&
                action("challenge", "Dispute payment", "payments")}
            </section>
          )}
        </div>
        <Chat post={o.post} />
      </div>
    </Page>
  );
}
function Gate({ role }: { role?: string }) {
  const { s } = useApp();
  useEffect(() => {
    sessionStorage.returnTo = location.pathname + location.search;
  }, []);
  return (
    <div className="card stack">
      <h3>
        {!s.me
          ? "Sign in to continue"
          : !s.me.verified
            ? "Verify your account"
            : "Complete your " + role + " profile"}
      </h3>
      {!s.me ? (
        <div className="actions">
          <A to="/login">Sign in</A>
          <A to="/join" tone="outline">
            Join free
          </A>
        </div>
      ) : (
        <A to={s.me.verified ? "/join/" + role : "/verify"}>Continue</A>
      )}
    </div>
  );
}
function Orders({ provider }: { provider?: boolean }) {
  const { s } = useApp(),
    orders = s.orders.filter(
      (o) => provider === undefined || (o.provider === s.me?.id) === provider,
    );
  return (
    <div className="stack">
      {orders.length ? (
        orders.map((o) => (
          <Link className="card between" to={"/orders/" + o.id} key={o.id}>
            <div>
              <strong>{o.terms.title}</strong>
              <small>
                {o.status} · {money(o.terms.cents)}
              </small>
            </div>
            <ChevronRight />
          </Link>
        ))
      ) : (
        <Empty>No agreements yet.</Empty>
      )}
    </div>
  );
}
function Dashboard({ work }: { work: boolean }) {
  const { act, s } = useApp(),
    me = s.me!;
  return (
    <Page
      wide
      title={work ? "Provider dashboard" : "Hiring dashboard"}
      sub={"Welcome, " + me.name}
    >
      <div className="actions">
        {work ? (
          <>
            <A to="/jobs">Find jobs</A>
            <A tone="outline" to="/me/services/new">
              List a service
            </A>
          </>
        ) : (
          <A to="/jobs/new">Post a job</A>
        )}
        <A tone="outline" to={work ? "/hire" : "/work"}>
          Switch to {work ? "hiring" : "providing"}
        </A>
        <A tone="outline" to={"/join/" + (work ? "provider" : "client")}>
          Edit profile
        </A>
      </div>
      {work && (
        <section className="card stack">
          <h3>Quick job availability</h3>
          {Date.parse(me.available) > s.now ? (
            <>
              <Timer expires={me.available} />
              <Action path="availability" data={{ minutes: 0 }}>
                Pause availability
              </Action>
            </>
          ) : (
            <small>Currently offline · {me.provider?.area}</small>
          )}
          <Form
            label={
              Date.parse(me.available) > s.now
                ? "Reset availability"
                : "Go available"
            }
            submit={(v) => act("availability", v)}
          >
            <Field
              label="Minutes from now"
              name="minutes"
              type="number"
              min={5}
              max={480}
              val={60}
            />
          </Form>
        </section>
      )}
      <h2>Agreements</h2>
      <Orders provider={work} />
      {work && (
        <>
          <h2>Requests and proposals</h2>
          <Cards
            posts={s.posts.filter(
              (p) =>
                p.target === me.id ||
                s.offers.some((o) => o.post === p.id && o.provider === me.id),
            )}
          />
        </>
      )}
      <h2>{work ? "My services" : "My jobs and requests"}</h2>
      <Cards
        posts={s.posts.filter(
          (p) => p.owner === me.id && (p.kind === "service") === work,
        )}
      />
    </Page>
  );
}
function Account() {
  const { s } = useApp(),
    me = s.me!;
  return (
    <Page title={me.name} sub={me.email}>
      <div className="card stack">
        {!me.verified ? (
          <A to="/verify">Verify email</A>
        ) : (
          <>
            <A to="/hire">Hire someone</A>
            <A tone="outline" to="/work">
              Offer services
            </A>
          </>
        )}
        <A tone="outline" to="/orders">
          My agreements
        </A>
        <A tone="outline" to="/inbox">
          Inbox
        </A>
        <A tone="outline" to="/saved">
          Saved listings
        </A>
        <A tone="outline" to="/documents">
          Documents
        </A>
        {me.role && <A to="/staff">Staff workspace</A>}
        <details>
          <summary>Devices and privacy</summary>
          {s.sessions.map((v, i) => (
            <p key={i}>
              {v.current ? "This device · " : ""}
              {v.device} · expires {date(v.expires)}
            </p>
          ))}
          <div className="stack">
            <Action path="auth/logout" data={{ all: true }} to="/">
              Sign out everywhere
            </Action>
            <a href="/api/state" download="Basqo-account.json">
              Download dashboard data
            </a>
            <Action
              path="close"
              ask="Deactivate this account and hide its listings? Support is required to restore access."
              to="/"
            >
              Deactivate account
            </Action>
          </div>
        </details>
        <Action path="auth/logout" to="/">
          Sign out
        </Action>
        <ReportForm subject="Account support or deletion request" />
        {s.reports.map((x) => (
          <div key={x.id}>
            <p>{x.body}</p>
            <strong>{x.decision || "Awaiting review"}</strong>
            {x.decision && <ReportForm subject={"Appeal " + x.id} />}
          </div>
        ))}
      </div>
    </Page>
  );
}
function Staff() {
  const { act } = useApp(),
    { data, error } = useQuery<{
      metrics: Fields;
      reports: Report[];
      audit: { action: string; reason: string }[];
    }>({ queryKey: ["staff"], queryFn: () => api("staff") });
  return (
    <Page title="Staff workspace">
      {error ? (
        "Staff sign-in required"
      ) : !data ? (
        "Loading…"
      ) : (
        <>
          <h2>Last 30 days</h2>
          <div className="grid">
            {Object.entries(data.metrics).map(([k, v]) => (
              <div className="card" key={k}>
                {k} · {v}
              </div>
            ))}
          </div>
          <h2>Reports</h2>
          {data.reports.map((r) => (
            <section className="card" key={r.id}>
              <small>{r.subject}</small>
              <p>{r.body}</p>
              {r.decision || (
                <Form
                  label="Record decision"
                  ask="Record this action in the audit log?"
                  submit={(v) =>
                    act("staff", { id: r.id, ...v, hide: !!v.hide })
                  }
                >
                  <Field name="reason" label="Decision and reason" />
                  <label>
                    <input name="hide" type="checkbox" /> Close reported listing
                    (safety or admin)
                  </label>
                </Form>
              )}
            </section>
          ))}
          <h2>Audit</h2>
          {data.audit.map((v, i) => (
            <p key={i}>
              {v.action} · {v.reason}
            </p>
          ))}
        </>
      )}
    </Page>
  );
}
const info: Record<string, [string, string]> = {
  "how-it-works": [
    "How Basqo works",
    "Describe your task, compare terms and agree on a price. Use your workspace for delivery, changes and completion.",
  ],
  pricing: [
    "Pricing",
    "Listing and hiring fees are USD 0.00. Prices are in USD. Agree payment terms directly with your provider.",
  ],
  safety: [
    "Safety",
    "Keep personal contact details private. Check qualifications before agreeing to work. Use the report link to raise issues. Basqo does not verify payments or guarantee work.",
  ],
  legal: [
    "Terms of use",
    "Private evaluation only. Use synthetic data and test transactions. No regulated services, commercial use or real payments. Launch terms are pending legal review.",
  ],
  privacy: [
    "Privacy",
    "Use a test email and a public alias. Provider profiles, reviews and published listings are visible to other visitors. Agreements and conversations are private to participants. Request deletion from Account.",
  ],
  accessibility: [
    "Accessibility",
    "Use Tab and Enter to navigate. Device reduced-motion settings are respected. Send accessibility feedback through account support.",
  ],
  install: [
    "Install Basqo",
    "In Chrome, open the browser menu and select Install app or Add to Home screen. On iPhone, open in Safari, choose Share, then Add to Home Screen. You can also keep using your browser.",
  ],
  help: [
    "Help and support",
    "Report problems from a listing or agreement. For account support and appeals, sign in and use the support form. This preview has no live support team.",
  ],
};
function Screen() {
  const { s, act } = useApp(),
    { me } = s,
    [section, id, edit] = location.pathname.slice(1).split("/"),
    q = new URLSearchParams(location.search);
  if (!section) return <Welcome />;
  if (info[section])
    return (
      <Page title={info[section][0]} sub={info[section][1]}>
        {section === "how-it-works" ? (
          <Ways />
        ) : (
          section === "help" && <A to="/account">Account</A>
        )}
      </Page>
    );
  if (section === "categories")
    return (
      <Page title="Service categories" wide>
        <Categories all />
      </Page>
    );
  if (["login", "recover"].includes(section) || (section === "join" && !id))
    return <Auth mode={section} />;
  if (section === "people") {
    const people = s.people.filter((p) => !id || p.id === id);
    return (
      <Page wide title="Service providers">
        {!people.length ? (
          <Empty>No public profiles yet.</Empty>
        ) : (
          <div className="grid">
            {people.map(({ id, name, provider: p, available }) => (
              <div className="card stack" key={id}>
                <span className="bubble">{name.slice(0, 2).toUpperCase()}</span>
                <Link to={"/people/" + id}>
                  <h3>{name}</h3>
                </Link>
                <strong>
                  {p.category} · From {money(p.rate)}
                </strong>
                <p>{p.bio}</p>
                <small>
                  {p.mode} · {p.area} · {p.languages}
                </small>
                <small>
                  {p.skills} · {p.schedule}
                </small>
                <p>{p.portfolio}</p>
                {Date.parse(available) > s.now && <Timer expires={available} />}
                <Reviews uid={id} />
                <Cards
                  posts={s.posts.filter(
                    (v) =>
                      v.kind === "service" &&
                      v.owner === id &&
                      v.status === "open",
                  )}
                />
                {me && me.id !== id && (
                  <>
                    {q.get("job") && (
                      <Action
                        path="invite"
                        data={{ id: q.get("job"), target: id }}
                        to={"/jobs/" + q.get("job")}
                      >
                        Invite to job
                      </Action>
                    )}
                    {!s.blocks.includes(id) ? (
                      <Action
                        path="block"
                        data={{ id }}
                        ask="Block new work and chat with this provider?"
                      >
                        Block
                      </Action>
                    ) : (
                      "Blocked"
                    )}
                    <ReportForm subject={id} />
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </Page>
    );
  }
  if (section === "services" || section === "jobs") {
    if (!id) return <Browse jobs={section === "jobs"} />;
    if (id === "new" && !edit)
      return (
        <Page
          title="Post a job"
          sub="Choose the right way to hire for your timeline."
        >
          <Ways />
        </Page>
      );
    if (id !== "new") {
      const p = s.posts.find((v) => v.id === id);
      if (p && !edit) return <Listing p={p} />;
      if (p && p.owner === me?.id && edit)
        return (
          <Editor
            kind={p.kind}
            post={edit === "repost" ? { ...p, id: "" } : p}
          />
        );
    }
  }
  if (!me) return <Gate />;
  if (section === "verify" && !me.verified) return <Auth mode="verify" />;
  if (section === "account" || section === "verify") return <Account />;
  if (!me.verified) return <Gate />;
  if (section === "join") return <Setup provider={id === "provider"} />;
  if (["work", "me"].includes(section) && !me.provider)
    return <Gate role="provider" />;
  if (
    (section === "hire" || (section === "jobs" && id === "new")) &&
    !me.client
  )
    return <Gate role="client" />;
  if (section === "work" || section === "hire")
    return <Dashboard work={section === "work"} />;
  if (section === "jobs" && id === "new")
    return <Editor kind={edit === "quick" ? "quick" : "standard"} />;
  if (section === "me" && id === "services") return <Editor kind="service" />;
  if (section === "orders") {
    if (!id)
      return (
        <Page title="Agreements">
          <Orders />
        </Page>
      );
    const o = s.orders.find((v) => v.id === id);
    if (o) return <Workspace o={o} />;
  }
  if (section === "documents")
    return (
      <Page
        title="Documents"
        sub="Open a brief, proposal or agreement to download its PDF."
      >
        <A to="/jobs/new/standard">New draft brief</A>
        {me.client && (
          <Suspense fallback="Loading…">
            <Legacy save={(d) => void act("jobs", d, "/jobs/:id")} />
          </Suspense>
        )}
        <h2>Briefs and quotes</h2>
        <Cards
          posts={s.posts.filter(
            (x) => x.owner === me.id || s.offers.some((o) => o.post === x.id),
          )}
        />
        <h2>Agreements</h2>
        <Orders />
      </Page>
    );
  if (section === "saved")
    return (
      <Page title="Saved listings">
        <Cards posts={s.posts.filter((x) => s.saved.includes(x.id))} />
      </Page>
    );
  if (section === "staff") return <Staff />;
  if (["inbox", "notifications"].includes(section))
    return (
      <Page title="Inbox">
        <div className="stack">
          {s.notices.length ? (
            <>
              <Action path="read">
                <Check /> Mark all read
              </Action>
              {s.notices.map((n) => (
                <Link className="card" key={n.id} to={n.path}>
                  {n.seen ? "" : "● "}
                  {n.body}
                  <small>{date(n.created)}</small>
                </Link>
              ))}
            </>
          ) : (
            <Empty>No notifications yet.</Empty>
          )}
          <h2>Conversations</h2>
          <Orders />
          <Cards
            posts={s.posts.filter(
              (p) =>
                p.target &&
                p.status !== "filled" &&
                [p.target, p.owner].includes(me.id),
            )}
          />
        </div>
      </Page>
    );
  return (
    <Page
      title="Page unavailable"
      sub="This link is private or no longer available."
    >
      <A to="/">Return home</A>
    </Page>
  );
}
const nav = [
  ["/", "Home", Home],
  ["/services", "Explore", Compass],
  ["/jobs/new", "Post a job", Plus],
  ["/jobs", "Find work", BriefcaseBusiness],
  ["/account", "Account", UserRound],
] as const;
function App() {
  const loc = useLocation(),
    go = useNavigate(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const { data: s, refetch } = useQuery<State>({
    queryKey: ["state"],
    queryFn: () => api("state"),
  });
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    setError("");
    document.title = "Basqo · Find help. Find work.";
    if (
      ![
        "/verify",
        "/login",
        "/join",
        "/recover",
        "/join/client",
        "/join/provider",
      ].includes(loc.pathname)
    )
      sessionStorage.removeItem("returnTo");
  }, [loc.key]);
  useEffect(() => {
    if (!s?.me) return;
    const events = new EventSource("/api/events");
    events.onmessage = () => void cache.invalidateQueries();
    return () => events.close();
  }, [s?.me?.id]);
  async function act(path: string, data: Data = {}, to?: string) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      const result = await api(path, data);
      if (result.code) sessionStorage.testCode = result.code;
      if (
        path === "auth/verify" ||
        path === "auth/logout" ||
        path === "close"
      ) {
        sessionStorage.removeItem("testCode");
        cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "state" });
      }
      await cache.invalidateQueries();
      if (to) go(to.replace(":id", result.id));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const me = s?.me;
  return (
    <>
      <header>
        <div className="bar">
          <Logo />
          <nav>
            {nav.map(([url, label, I]) => (
              <NavLink key={url} to={url} end>
                <I />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="actions">
            {me ? (
              <>
                <Link aria-label="Inbox" className="bell" to="/inbox">
                  <Bell />
                  {s.notices.some((n) => !n.seen) && <i />}
                </Link>
                <A to="/account">{me.name.slice(0, 16)}</A>
              </>
            ) : (
              <>
                <Link to="/login">Sign in</Link>
                <A to="/join">Join free</A>
              </>
            )}
          </div>
        </div>
      </header>
      {error && (
        <div className="toast" role="alert">
          {error}
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}
      <main>
        {loc.pathname !== "/" && (
          <button
            className="back"
            onClick={() => (history.state?.idx ? go(-1) : go("/"))}
          >
            <ArrowLeft />
            Back
          </button>
        )}
        {s ? (
          <C.Provider value={{ s, act, busy }}>
            <Screen key={loc.key} />
          </C.Provider>
        ) : (
          <Empty>
            Connecting to Basqo…{" "}
            <button onClick={() => void refetch()}>Retry</button>
          </Empty>
        )}
      </main>
      <footer>
        <Logo />
        <div className="actions">
          {Object.entries(info).map(([k, [label]]) => (
            <Link key={k} to={"/" + k}>
              {label}
            </Link>
          ))}
        </div>
        <small>Private preview · Use test data only</small>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <QueryClientProvider client={cache}>
      <App />
    </QueryClientProvider>
  </BrowserRouter>,
);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").then((reg) => {
    const check = () => {
      if (reg.waiting && confirm("Basqo update available. Reload now?")) {
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => location.reload(),
          { once: true },
        );
        reg.waiting.postMessage("activate");
      }
    };
    check();
    reg.onupdatefound = () =>
      reg.installing?.addEventListener("statechange", check);
  });
