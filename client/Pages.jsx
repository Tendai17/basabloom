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
} from "lucide-react";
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
    <a href="#home" className="brand">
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
function Planner({ choice, setChoice }) {
  const [saved, setSaved] = useState(false);
  function exportBrief(e) {
    e.preventDefault();
    const { description, budget, location, due } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    const text = [
      "BasaBloom project brief",
      choice,
      description.trim(),
      "Budget — US$" + budget,
      "Location — " + location.trim(),
      "Target date — " + due,
    ].join("\n\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    link.download = "BasaBloom-brief.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    setSaved(true);
  }
  return (
    <section id="plan" className="planner">
      <div>
        <div className="eyebrow">
          <FileText size={18} /> PROJECT PLANNER
        </div>
        <h2>What would you like to get done?</h2>
        <p>
          Put your ideas, budget and deadline in one brief. Download it to share
          with a professional when you’re ready.
        </p>
        <small>
          This planner works on your device. It doesn’t publish your brief. Live
          bookings and accounts aren’t available on this site yet.
        </small>
      </div>
      <form
        onSubmit={exportBrief}
        onChange={() => setSaved(false)}
        className="stack"
      >
        <label>
          Service
          <select value={choice} onChange={(e) => setChoice(e.target.value)}>
            {services.map(([name, , items]) => (
              <optgroup label={name} key={name}>
                {items.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label>
          Project details
          <textarea
            rows={4}
            name="description"
            required
            maxLength={3000}
            placeholder="What do you need, and what should the finished work include?"
          />
        </label>
        <div className="duo">
          <label>
            Budget (USD)
            <input
              name="budget"
              type="number"
              min="1"
              required
              placeholder="100"
            />
          </label>
          <label>
            Target date
            <input
              name="due"
              type="date"
              required
              min={new Date(Date.now() + 7200000).toISOString().slice(0, 10)}
            />
          </label>
        </div>
        <label>
          Location
          <input
            name="location"
            placeholder="Remote or a city in Zimbabwe"
            required
            maxLength={90}
          />
        </label>
        <button className="btn">
          <Download size={17} /> Download brief
        </button>
        {saved && (
          <small role="status">
            Your brief is ready. Check your downloads.
          </small>
        )}
      </form>
    </section>
  );
}
function Pages() {
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState(null),
    [choice, setChoice] = useState("Logo design");
  const results = services
    .map(([name, , items], i) => ({
      name,
      i,
      items: items.filter((item) =>
        filter
          ?.toLowerCase()
          .split(/\s+/)
          .every((term) => (name + " " + item).toLowerCase().includes(term)),
      ),
    }))
    .filter((group) => group.items.length);
  function search(text) {
    setQuery(text);
    setFilter(text.trim());
    requestAnimationFrame(() =>
      document.getElementById("services").scrollIntoView(),
    );
  }
  return (
    <>
      <header id="home">
        <div className="wrap bar">
          <Brand />
          <div className="toplinks">
            <a href="#services" onClick={() => setFilter(null)}>
              Explore services
            </a>
            <a href="#plan">Plan a project</a>
            <a href="#about">How it works</a>
            <Install />
          </div>
        </div>
      </header>
      <main className="wrap">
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
                <a key={t} href="#services" onClick={() => search(t)}>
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
            <a
              href="#services"
              onClick={() => search("Photography")}
              className="tag"
            >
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
            <h2>
              {filter === null
                ? "Explore categories"
                : filter
                  ? "Results for “" + filter + "”"
                  : "All services"}
            </h2>
            {filter === null ? (
              <button onClick={() => search("")}>
                All services <ArrowRight size={17} />
              </button>
            ) : (
              <button
                onClick={() => {
                  setFilter(null);
                  setQuery("");
                }}
              >
                Back to categories <X size={16} />
              </button>
            )}
          </div>
          {filter === null ? (
            <div className="cats">
              {services.slice(0, 6).map(([name, Icon], i) => (
                <a href="#services" onClick={() => search(name)} key={name}>
                  <span className={"c" + i}>
                    <Icon size={25} />
                  </span>
                  {name}
                  <ArrowUpRight className="corner" size={18} />
                </a>
              ))}
            </div>
          ) : (
            <>
              {results.length ? (
                <>
                  <p>Choose a service to start your project brief.</p>
                  {results.map(({ name, items }) => (
                    <div className="serviceGroup" key={name}>
                      <h3>{name}</h3>
                      <div className="row">
                        {items.map((item) => (
                          <a
                            className="chip"
                            key={item}
                            href="#plan"
                            onClick={() => setChoice(item)}
                          >
                            {item}
                            <ArrowUpRight size={15} />
                          </a>
                        ))}
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <p>
                  No matching service.{" "}
                  <a href="#plan" onClick={() => setChoice("Custom project")}>
                    Plan a custom project →
                  </a>
                </p>
              )}
            </>
          )}
        </section>
        <Planner choice={choice} setChoice={setChoice} />
        <section id="about">
          <h2>How it works</h2>
          <div className="steps">
            {["Explore a skill", "Write your brief", "Compare quotes"].map(
              (name, i) => (
                <div key={name}>
                  <small>0{i + 1}</small>
                  <h3>{name}</h3>
                  <p>
                    {
                      [
                        "Search for the kind of work you need, from a new logo to an online shop.",
                        "Describe the work, set your budget in US dollars and pick a date.",
                        "Share the downloaded brief with professionals. Compare their portfolios, prices and timelines before hiring.",
                      ][i]
                    }
                  </p>
                </div>
              ),
            )}
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap bar">
          <Brand />
          <small>Zimbabwe · USD</small>
          <a href="#services">Explore services</a>
          <a href="#plan">
            Plan a project <ArrowUpRight size={15} />
          </a>
        </div>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<Pages />);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(console.error);
