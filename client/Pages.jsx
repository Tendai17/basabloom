import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  CodeXml,
  Download,
  Feather,
  FileText,
  Megaphone,
  PenTool,
  Search,
  Video,
  X,
  BriefcaseBusiness,
  Shapes,
  Heart,
  House,
  FolderOpen,
  Store,
  WifiOff,
} from "lucide-react";
import { root, path, read, write } from "./records.js";
import { routes } from "./routes.js";
import { Editor, Workspace, Viewer } from "./Business.jsx";
import "./style.css";
import "./pages.css";

const services = [
  [
    "Graphic design",
    PenTool,
    [
      "Logo design",
      "Brand identity",
      "Flyers & posters",
      "Packaging",
      "Illustration",
    ],
  ],
  [
    "Web development",
    CodeXml,
    [
      "Business website",
      "Online shop",
      "Mobile app",
      "Website maintenance",
      "Software development",
    ],
  ],
  [
    "Photography",
    Camera,
    [
      "Event photography",
      "Product photography",
      "Portraits",
      "Wedding photography",
      "Photo editing",
    ],
  ],
  [
    "Digital marketing",
    Megaphone,
    [
      "Social media management",
      "Search engine optimisation",
      "Digital advertising",
      "Content strategy",
    ],
  ],
  [
    "Video editing",
    Video,
    [
      "Short videos & reels",
      "Event videography",
      "Animation",
      "YouTube editing",
      "Motion graphics",
    ],
  ],
  [
    "Writing & translation",
    Feather,
    [
      "Copywriting",
      "Proofreading",
      "Translation",
      "CV writing",
      "Blog articles",
    ],
  ],
  [
    "Business support",
    BriefcaseBusiness,
    ["Virtual assistance", "Bookkeeping", "Data entry", "Presentations"],
  ],
  [
    "Other services",
    Shapes,
    ["Tutoring", "Computer repairs", "Event decoration", "Custom project"],
  ],
];
const asset = import.meta.env.BASE_URL;
function Brand() {
  return (
    <a href={root} className="brand">
      <img src={asset + "flower.svg"} width="35" alt="" />
      BasaBloom
    </a>
  );
}

let installation;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installation = event;
});
function Install() {
  const modal = useRef();
  const [installed, setInstalled] = useState(
    window.matchMedia("(display-mode: standalone)").matches ||
      navigator.standalone,
  );
  async function install() {
    if (!installation) return modal.current.showModal();
    const event = installation;
    installation = null;
    await event.prompt();
    if ((await event.userChoice).outcome === "accepted") setInstalled(true);
  }
  return (
    <>
      {installed ? (
        <span className="green">
          <Check size={17} /> Installed
        </span>
      ) : (
        <button onClick={install} className="btn">
          <Download size={17} />
          Install app
        </button>
      )}
      <dialog ref={modal} aria-labelledby="install-title">
        <form method="dialog">
          <button aria-label="Close">
            <X />
          </button>
        </form>
        <h2 id="install-title">Install BasaBloom</h2>
        <p>
          Keep the service guide and project planner on your device, even when
          you’re offline.
        </p>
        <p>
          <b>Android or desktop</b>
          <br />
          In Chrome or Edge, open the browser menu and choose Install app or Add
          to Home screen.
        </p>
        <p>
          <b>iPhone or iPad</b>
          <br />
          In Safari, tap Share, then Add to Home Screen.
        </p>
      </dialog>
    </>
  );
}

const route = location.pathname
  .slice(root.length)
  .split("/")[0]
  .replace(/^index[.]html$/, "");
if (!route && location.hash === "#plan") location.replace(path("brief"));
const params = new URLSearchParams(location.search);
const menu = [
  ["", "Home", House],
  ["services", "Services", Search],
  ["brief", "Plan", FileText],
  ["sell", "Sell", Store],
  ["workspace", "Workspace", FolderOpen],
];
function Home() {
  const [query, setQuery] = useState("");
  const search = (q) => location.assign(path("services", { q: q.trim() }));
  return (
    <>
      {" "}
      <div className="hero">
        <div className="copy">
          <div className="eyebrow">
            <span /> ZIMBABWE’S FREELANCE MARKETPLACE
          </div>
          <h1>
            Plan your project.
            <br />
            <em>Get a quote.</em>
          </h1>
          <p>
            Explore creative, digital and business services across Zimbabwe.
            Plan your next project in minutes.
          </p>
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              search(query);
            }}
          >
            <Search size={21} />
            <input
              type="search"
              aria-label="Search services"
              placeholder="What do you need help with?"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="btn">
              Search <ArrowRight size={18} />
            </button>
          </form>
          <div className="popular">
            <b>Try</b>
            {["Logo design", "Website", "Photography"].map((t) => (
              <a key={t} href={path("services", { q: t })}>
                {t}
              </a>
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
          <a href={path("services", { q: "Photography" })} className="tag">
            <span>
              <Camera />
            </span>
            Photography
            <ArrowUpRight size={18} />
          </a>
        </div>
      </div>
      <section id="services">
        <div className="split">
          <h2>Explore categories</h2>
          <a href={path("services")}>
            All services <ArrowRight size={17} />
          </a>
        </div>
        <div className="cats">
          {services.slice(0, 6).map(([name, Icon], i) => (
            <a href={path("services", { category: name })} key={name}>
              <span className={"c" + i}>
                <Icon size={25} />
              </span>
              {name}
              <ArrowUpRight className="corner" size={18} />
            </a>
          ))}
        </div>
      </section>
      <div className="pathways">
        {[
          [
            "brief",
            FileText,
            "Write a brief",
            "Set a budget and deadline. Share a link or download a branded PDF.",
          ],
          [
            "sell",
            Store,
            "Offer your services",
            "Create a service card with prices, delivery times and packages.",
          ],
          [
            "workspace",
            FolderOpen,
            "My workspace",
            "Compare quotes and track projects saved on this device.",
          ],
        ].map(([url, Icon, title, copy]) => (
          <a key={url} href={path(url)}>
            <Icon />
            <div>
              <h3>{title}</h3>
              <p>{copy}</p>
            </div>
            <ArrowUpRight size={19} />
          </a>
        ))}
      </div>
    </>
  );
}
function Directory() {
  const [query, setQuery] = useState(params.get("q") || "");
  const [category, setCategory] = useState(params.get("category") || "");
  const [only, setOnly] = useState(params.has("saved"));
  const [saved, setSaved] = useState(read("stars", []));
  const [error, setError] = useState("");
  function toggle(item) {
    const next = saved.includes(item)
      ? saved.filter((s) => s !== item)
      : [...saved, item];
    try {
      write("stars", next);
      setSaved(next);
    } catch (e) {
      setError(e.message);
    }
  }
  const terms = query.toLowerCase().trim().split(/\s+/);
  const groups = services
    .map(([name, Icon, items], i) => ({
      name,
      Icon,
      i,
      items: items.filter(
        (item) =>
          (!category || category === name) &&
          (!only || saved.includes(item)) &&
          terms.every((t) => (name + " " + item).toLowerCase().includes(t)),
      ),
    }))
    .filter((g) => g.items.length);
  return (
    <>
      <div className="intro">
        <div className="eyebrow">
          <span /> SERVICE DIRECTORY
        </div>
        <h1>Explore services</h1>
        <p>Choose a skill to start your brief or save it for later.</p>
        <div className="finder">
          <input
            type="search"
            aria-label="Search services"
            placeholder="Search skills"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All categories</option>
            {services.map(([name]) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <button
            aria-pressed={only}
            className={only ? "btn" : "chip"}
            onClick={() => setOnly(!only)}
          >
            <Heart size={17} />
            Saved ({saved.length})
          </button>
          <button
            onClick={() => {
              setOnly(false);
              setQuery("");
              setCategory("");
            }}
          >
            Reset
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="cards">
        {groups.map(({ name, Icon, i, items }) => (
          <div className="panel" key={name}>
            <div className="row">
              <span className={"skill c" + i}>
                <Icon />
              </span>
              <h3>{name}</h3>
            </div>
            {items.map((item) => (
              <div className="split skillRow" key={item}>
                <a href={path("brief", { service: item })}>
                  {item} <ArrowUpRight size={15} />
                </a>
                <button
                  onClick={() => toggle(item)}
                  aria-label={"Save " + item}
                  aria-pressed={saved.includes(item)}
                >
                  <Heart
                    size={18}
                    fill={saved.includes(item) ? "currentColor" : "none"}
                  />
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
      {!groups.length && (
        <div className="empty">
          {only
            ? "No saved skills match these filters."
            : "No matching services."}
        </div>
      )}
      <a href={path("brief", { service: "Custom project" })}>
        Start a custom project <ArrowRight size={18} />
      </a>
    </>
  );
}
function Guide() {
  return (
    <div className="narrow">
      <div className="eyebrow">
        <span /> USING BASABLOOM
      </div>
      <h1>Help & safety</h1>
      <h3>How can I get quotes?</h3>
      <p>
        Choose a skill, save a brief and send its link to professionals you know
        by WhatsApp, email or another channel. They can open the link and create
        a quote. Save each reply link in the same browser. Open your original
        brief to compare prices and delivery times.
      </p>
      <a href={path("brief")}>Create a brief →</a>
      <h3>How do I offer my work?</h3>
      <p>
        Make a service card with up to three packages and share its link. A
        client can choose a package to start a brief. Reply to their brief link
        so your quote stays connected to the project.
      </p>
      <div className="row">
        <a href={path("sell")}>Make a service card →</a>
        <a href={path("quote")}>Write a quote →</a>
      </div>
      <h3>Who can see my information?</h3>
      <p>
        Documents are saved in this browser. Anyone with a shared link can read,
        change or forward its contents. Links are snapshots and cannot be
        revoked by deleting a document. Avoid private addresses, ID numbers,
        passwords and financial details. Use PDF downloads if a messaging app
        cuts off a long link.
      </p>
      <h3>What happens when I choose a quote?</h3>
      <p>
        Share your selection directly with the provider. This site has no shared
        accounts, public provider listings, messaging or payment processing. No
        funds are held here. Verify identities and references independently,
        then agree on deliverables, dates, payment milestones and cancellation
        terms in writing.
      </p>
      <h3>Can I work offline?</h3>
      <p>
        Open the app online first and wait for the offline ready message. Use
        Install app to add it to your device. You can create and export
        documents offline. Reconnect to send links. Clearing site data removes
        saved records. Keep a separate copy of important documents.
      </p>
    </div>
  );
}
function Pages() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [ready, setReady] = useState(false);
  const [update, setUpdate] = useState(false);
  React.useEffect(() => {
    if (!navigator.serviceWorker?.controller) return;
    const show = () => setUpdate(true);
    navigator.serviceWorker.addEventListener("controllerchange", show);
    return () =>
      navigator.serviceWorker.removeEventListener("controllerchange", show);
  }, []);
  React.useEffect(() => {
    const change = () => setOffline(!navigator.onLine);
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.ready.then(() => setReady(true));
    const refresh = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  const current = (key) => (key === route ? "page" : undefined);
  return (
    <>
      <header>
        <div className="wrap bar">
          <Brand />
          <div className="toplinks">
            {menu.slice(1).map(([key, label]) => (
              <a href={path(key)} aria-current={current(key)} key={key}>
                {key === "brief"
                  ? "Plan a project"
                  : key === "sell"
                    ? "For providers"
                    : label}
              </a>
            ))}
            <a href={path("guide")} aria-current={current("guide")}>
              Help
            </a>
            <Install />
          </div>
        </div>
      </header>
      <div className="wrap bridge">
        {__LIVE_URL__ ? (
          <a href={__LIVE_URL__}>
            Open live marketplace <ArrowUpRight size={16} />
          </a>
        ) : (
          <small>
            Offline tools · Save documents on this device and share by link.
            Live accounts and bookings require the marketplace server.
          </small>
        )}
      </div>
      {update && (
        <aside>
          Update ready. Save your work, then{" "}
          <button onClick={() => location.reload()}>reload BasaBloom</button>.
        </aside>
      )}
      {offline && (
        <div className="offline">
          <WifiOff size={16} /> Offline · Working on this device
        </div>
      )}
      <main className="wrap">
        {route === "" ? (
          <Home />
        ) : route === "services" ? (
          <Directory />
        ) : route === "workspace" ? (
          <Workspace />
        ) : route === "view" ? (
          <Viewer params={params} />
        ) : route === "guide" ? (
          <Guide />
        ) : (
          <Editor
            services={services}
            params={params}
            route={route}
            title={routes[route][0]}
          />
        )}
      </main>
      <footer>
        <div className="wrap bar">
          <Brand />
          <small>Zimbabwe · USD {ready ? " · Offline ready" : ""}</small>
          <a href={path("quote")}>Create a quote</a>
          <a href={path("guide")}>Help & safety</a>
        </div>
      </footer>
      <div className="dock" role="navigation" aria-label="Main">
        {menu.map(([key, label, Icon]) => (
          <a key={key} href={path(key)} aria-current={current(key)}>
            <Icon size={21} />
            {label}
          </a>
        ))}
      </div>
    </>
  );
}
createRoot(document.getElementById("root")).render(<Pages />);
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register(root + "sw.js", { scope: root })
    .catch(console.error);
