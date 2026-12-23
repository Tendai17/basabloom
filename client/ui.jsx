import React, { useState as state, createContext, useContext } from "react";
import { Link as L } from "react-router-dom";
import {
  CheckCircle2,
  Heart,
  Star,
  PenTool,
  CodeXml,
  Camera,
  Megaphone,
  Video,
  Feather,
  BriefcaseBusiness,
  Shapes,
  BookOpen,
  Wrench,
  House,
} from "lucide-react";
const Ctx = createContext(),
  useApp = () => useContext(Ctx);
export {
  Ctx,
  useApp,
  icons,
  money,
  time,
  day,
  open,
  fields,
  pic,
  read,
  api,
  Form,
  F,
  Upload,
  Terms,
  Portfolio,
  Rating,
  Cards,
};
const icons = [
  PenTool,
  CodeXml,
  Camera,
  Megaphone,
  Video,
  Feather,
  BriefcaseBusiness,
  Shapes,
  BookOpen,
  Wrench,
  House,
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
              {i.link && (
                <a href={i.link} rel="noreferrer" target="_blank">
                  View project ↗
                </a>
              )}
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
            <F n="link" type="url" optional t="Project link · optional" />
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
function Rating({ id }) {
  const { reviews } = useApp();
  const ratings = reviews.filter((x) => x.sellerID === id);
  if (!ratings.length) return <small>New provider</small>;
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
          I = icons[i] || Shapes,
          saved = me?.saved.includes(l._id);
        return (
          <article
            key={l._id}
            className={l.kind === "request" ? "jobCard" : ""}
          >
            <L to={"/item/" + l._id}>
              {l.cover ? (
                <img
                  className="cover"
                  src={pic(l.cover)}
                  alt=""
                  loading="lazy"
                />
              ) : (
                <div className={"cover c" + (i % 8)}>
                  <I size={44} />
                </div>
              )}
              <div className="pad">
                <small>
                  {l.urgent && "Quick Job · "}
                  {l.category} · {l.remote ? "Remote" : l.city}{" "}
                  {!open(l) && "· Closed"}
                </small>
                <h3>{l.title}</h3>
                {l.kind === "request" && (
                  <p className="snippet">{l.description}</p>
                )}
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
                {l.urgent && l.deadline && (
                  <small>Offers close {time(l.deadline)}</small>
                )}
                {l.match?.reason && <p className="green">{l.match.reason}</p>}
                {l.restriction && <small>{l.restriction}</small>}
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
