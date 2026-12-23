import React, { useState, useRef, useEffect } from "react";
import { Link as L, useParams } from "react-router-dom";
import {
  ArrowRight,
  Sparkles,
  Store,
  ShoppingBag,
  X,
  Check,
} from "lucide-react";
import { useApp, api, read, Form, F, pic, Portfolio, Rating } from "./ui.jsx";
import {
  key,
  aliases,
  categories,
  vocabulary,
  limit,
  maxTag,
} from "../shared/skills.js";
export function Choices({ next = "" }) {
  return (
    <div className="choices">
      {[
        [
          "provider",
          "I offer services",
          "Sell packages and respond to jobs.",
          Store,
        ],
        [
          "client",
          "I need a service",
          "Buy a package or compare offers.",
          ShoppingBag,
        ],
      ].map(([role, title, text, Icon]) => (
        <L key={role} to={"/join/" + role + next}>
          <Icon />
          <span>
            <strong>{title}</strong>
            <small>{text}</small>
          </span>
          <ArrowRight size={18} />
        </L>
      ))}
    </div>
  );
}
export function Gate({ role }) {
  return (
    <div className="empty">
      <h2>Finish your {role} profile</h2>
      <p>
        {role === "provider"
          ? "Add your services, skills and work preferences before publishing or responding."
          : "Add your hiring details before posting a job or requesting a service."}
      </p>
      <L className="btn" to={"/onboard/" + role}>
        Continue setup
      </L>
    </div>
  );
}
export function Skills({ items = [], set, groups = false }) {
  const [q, search] = useState("");
  const options = groups
    ? categories
    : [
        ...new Set(
          [...vocabulary, ...aliases.keys()]
            .filter((s) => s.includes(q.toLowerCase()))
            .map(key),
        ),
      ];
  const shown = options.filter(
    (s) =>
      !items.includes(s) &&
      (!groups || s.toLowerCase().includes(q.toLowerCase())),
  );
  const add = (s) => {
    if (s && items.length < limit && !items.includes(s)) set([...items, s]);
    search("");
  };
  return (
    <fieldset>
      <legend>{groups ? "Categories" : "Skills"}</legend>
      <div className="row">
        {items.map((s) => (
          <button
            type="button"
            className="chip active"
            key={s}
            onClick={() => set(items.filter((x) => x !== s))}
          >
            {s}
            <X size={14} />
          </button>
        ))}
      </div>
      <input
        aria-label={groups ? "Search categories" : "Search skills"}
        placeholder={groups ? "Search categories" : "Search or add a skill"}
        value={q}
        maxLength={maxTag}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(groups ? shown[0] : key(q));
          }
        }}
      />
      <div className="row">
        {shown.slice(0, groups ? 12 : 7).map((s) => (
          <button type="button" className="chip" key={s} onClick={() => add(s)}>
            + {s}
          </button>
        ))}
      </div>
      {!groups && (
        <button
          type="button"
          disabled={!q.trim() || items.length >= limit}
          onClick={() => add(key(q))}
        >
          Add my own skill
        </button>
      )}
      <small>Choose 1–{limit}. Select a chosen tag to remove it.</small>
    </fieldset>
  );
}
export function Assistant({ role, apply }) {
  const [text, set] = useState(""),
    [ok, approve] = useState(false),
    [result, show] = useState(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function ask() {
    wait(true);
    fail("");
    try {
      show(await api("assist", { role, approved: ok, text }));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  function dismiss(k) {
    show({ ...result, [k]: null });
  }
  return (
    <details className="helper">
      <summary>
        <Sparkles size={16} />{" "}
        {role === "provider"
          ? "Help me describe my work"
          : "Help me write a brief"}
      </summary>
      <label>
        Describe it in your own words
        <textarea
          value={text}
          onChange={(e) => set(e.target.value)}
          maxLength={500}
        />
      </label>
      <small>
        Leave out names, contacts and street addresses. Only this text is used.
        Review each change before applying.
      </small>
      <label>
        <input
          type="checkbox"
          checked={ok}
          onChange={(e) => approve(e.target.checked)}
        />
        Share this text with the configured AI service
      </label>
      <button
        type="button"
        disabled={busy || text.trim().length < 3}
        onClick={ask}
      >
        {busy ? "Preparing…" : "Get suggestions"}
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div>
          <h3>{result.source}</h3>
          {Object.entries({
            title: "Title",
            description: role === "provider" ? "Introduction" : "Deliverables",
            skills: "Skills",
            categories: "Categories",
          }).map(([k, label]) =>
            result[k]?.length ? (
              <div className="suggestion" key={k}>
                <label>
                  {label}
                  <textarea
                    value={
                      Array.isArray(result[k])
                        ? result[k].join(", ")
                        : result[k]
                    }
                    onChange={(e) => show({ ...result, [k]: e.target.value })}
                  />
                </label>
                <div className="row">
                  <button
                    type="button"
                    onClick={() => {
                      const v = result[k];
                      if (
                        apply(
                          k,
                          ["skills", "categories"].includes(k)
                            ? Array.isArray(v)
                              ? v
                              : v
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean)
                            : v,
                        ) !== false
                      )
                        dismiss(k);
                    }}
                  >
                    Apply {label.toLowerCase()}
                  </button>
                  <button type="button" onClick={() => dismiss(k)}>
                    Dismiss
                  </button>
                </div>
              </div>
            ) : null,
          )}
          {result.questions.map((q) => (
            <p key={q}>{q}</p>
          ))}
        </div>
      )}
    </details>
  );
}
const modes = ["Both", "Remote", "On site"];
const defaultMode = { provider: "Both", client: "Remote" };
export const localDate = (d) =>
  d ? new Date(Date.parse(d) + 7200000).toISOString().slice(0, 16) : "";
export function Onboarding() {
  const { role } = useParams(),
    { me, run, navigate } = useApp();
  const pro = role === "provider",
    other = me.roles?.[pro ? "client" : "provider"];
  const draft = me.drafts?.[role],
    existing = me.roles?.[role];
  const [step, go] = useState(draft?.step || 0),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [photo, upload] = useState(null);
  const [v, update] = useState(() => ({
    given: other?.given || "",
    surname: other?.surname || "",
    display: me.username,
    city: me.city,
    area: me.area || "",
    mode: defaultMode[role],
    description: other ? "" : me.description || "",
    categories: me.categories || [],
    skills: me.skills || [],
    experience: "Starting out",
    areas: me.city,
    frequency: "Immediate",
    quick: true,
    business: false,
    communication: "Inbox",
    notifications: true,
    ...existing,
    ...draft,
    earliest: draft ? draft.earliest || "" : localDate(existing?.earliest),
    rate: String(draft?.rate ?? existing?.rate ?? ""),
  }));
  const form = useRef();
  if (!["provider", "client"].includes(role)) return <Choices />;
  const edit = (k, value) => {
    update((old) => ({ ...old, [k]: value }));
    fail("");
  };
  const displayPhoto =
    photo ??
    (!pro && !v.business
      ? ""
      : v.image
        ? pic(v.image)
        : pro && !existing && !draft && me.image
          ? pic(me.image)
          : "");
  function field(n, t, options, extra = {}) {
    const settings = {
      name: n,
      required: true,
      value: v[n] ?? "",
      onChange: (e) => edit(n, e.target.value),
      ...extra,
    };
    return (
      <label>
        {t}
        {Array.isArray(options) ? (
          <select {...settings}>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : options === "area" ? (
          <textarea rows={4} maxLength={900} {...settings} />
        ) : (
          <input maxLength={100} type={options || "text"} {...settings} />
        )}
      </label>
    );
  }
  const tick = (n, t) => (
    <label>
      <input
        type="checkbox"
        checked={!!v[n]}
        onChange={(e) => edit(n, e.target.checked)}
      />
      {t}
    </label>
  );
  async function save(next, exit = false) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const finish = next === 4;
      const values = {
        ...v,
        earliest: finish && v.earliest ? v.earliest + ":00+02:00" : v.earliest,
      };
      if (
        pro &&
        step === 1 &&
        next === 2 &&
        (!v.categories.length || !v.skills.length)
      )
        throw Error("Select a category and at least one skill.");
      await api("onboarding/" + role, {
        values,
        finish,
        step: Math.min(3, next),
        photo: photo || undefined,
        remove: photo === "",
      });
      await run(
        "portal",
        { role },
        exit ? "/work" : finish ? (pro ? "/find" : "/hire") : null,
        exit ? "Progress saved" : finish ? "Your profile is ready" : "",
      );
      if (!exit && !finish) {
        go(next);
        window.scrollTo(0, 0);
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const steps = [
    "About you",
    pro ? "Services" : "Hiring needs",
    "Preferences",
    "Preview",
  ];
  return (
    <section className="narrow setup">
      <div className="split">
        <span className="eyebrow">
          {role.toUpperCase()} PROFILE · {step + 1} OF 4
        </span>
        <button disabled={busy} onClick={() => save(step, true)}>
          Save and exit
        </button>
      </div>
      <div className="progress">
        {steps.map((label, i) => (
          <i key={i} className={i <= step ? "done" : ""} />
        ))}
      </div>
      <form
        ref={form}
        className="stack panel"
        onSubmit={(e) => {
          e.preventDefault();
          save(step + 1);
        }}
      >
        <h1>{steps[step]}</h1>
        {step === 0 && (
          <>
            {!pro && (
              <div className="row">
                {["Hiring for myself", "Hiring for a business"].map(
                  (label, i) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={v.business === !!i}
                      className={"chip " + (v.business === !!i ? "active" : "")}
                      onClick={() => edit("business", !!i)}
                    >
                      {label}
                    </button>
                  ),
                )}
              </div>
            )}
            <div className="duo">
              {field("given", "First and other given names")}
              {field("surname", "Surname")}
            </div>
            {field("display", "Public display name", "text", { maxLength: 50 })}
            <label>
              Account email · private
              <input value={me.email} readOnly />
            </label>
            <div className="duo">
              {field("city", "City or town")}
              {field("area", "Suburb or service area")}
            </div>
            {(pro || v.business) && (
              <div className="row">
                {displayPhoto ? (
                  <img
                    className="avatar big"
                    src={displayPhoto}
                    alt="Preview"
                  />
                ) : (
                  <b className="avatar big">{v.display?.slice(0, 1)}</b>
                )}
                <label>
                  {pro ? "Photo" : "Company logo"} · optional
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={async (e) => {
                      try {
                        if (e.target.files.length)
                          upload(await read(e.target.files[0]));
                      } catch (e) {
                        fail(e.message);
                      }
                    }}
                  />
                </label>
                {displayPhoto && (
                  <button type="button" onClick={() => upload("")}>
                    Remove image
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {step === 1 && (
          <>
            {pro ? (
              <>
                <Assistant
                  role={role}
                  apply={(k, x) => {
                    if (
                      k === "categories" &&
                      x.some((c) => !categories.includes(c))
                    ) {
                      fail("Use an existing category");
                      return false;
                    }
                    if (Array.isArray(x))
                      x = [
                        ...new Set([
                          ...v[k],
                          ...x.map((s) => (k === "skills" ? key(s) : s)),
                        ]),
                      ].slice(0, limit);
                    else if (
                      v[k] &&
                      !confirm("Replace your current " + k + "?")
                    )
                      return false;
                    edit(k, x);
                  }}
                />
                {field("services", "What services do you offer?", "area", {
                  placeholder: "List one service per line",
                })}
                {field("title", "Professional title")}
                <Skills
                  groups
                  items={v.categories}
                  set={(x) => edit("categories", x)}
                />
                <Skills items={v.skills} set={(x) => edit("skills", x)} />
                {field("experience", "Experience level", [
                  "Starting out",
                  "Intermediate",
                  "Experienced",
                  "Expert",
                ])}
                {field("languages", "Languages")}
                {field("link", "Portfolio link · optional", "url", {
                  required: false,
                  placeholder: "https://",
                })}
              </>
            ) : (
              <>
                {v.business && (
                  <>
                    {field("company", "Trading name")}
                    {field("companyBio", "Company description", "area", {
                      minLength: 10,
                    })}
                    {field("industry", "Line of business", "text", {
                      list: "sectors",
                    })}
                    <datalist id="sectors">
                      {[
                        "Agriculture",
                        "Construction",
                        "Education",
                        "Health",
                        "Retail",
                        "Hospitality",
                        "Transport",
                        "Technology",
                        "Other",
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </datalist>
                    {v.industry === "Other" && field("other", "Other industry")}
                    {field("location", "Company town")}
                    {field("position", "Your role")}
                    {field("website", "Website · optional", "url", {
                      required: false,
                    })}
                    {field("size", "Team size · optional", "text", {
                      required: false,
                    })}
                  </>
                )}
                {field("communication", "Preferred communication", [
                  "Inbox",
                  "Phone",
                  "WhatsApp",
                ])}
                {v.communication !== "Inbox" &&
                  field("phone", "Phone number · private", "tel")}
              </>
            )}
            {field(
              "description",
              pro
                ? "Introduction · who you are, what you do and for whom"
                : "What do you need help with?",
              "area",
              { minLength: 15 },
            )}
          </>
        )}
        {step === 2 && (
          <>
            {field("mode", "Work mode", modes)}
            {pro ? (
              <>
                {v.mode !== "Remote" &&
                  field(
                    "areas",
                    "Service towns or suburbs · comma separated",
                    "text",
                    { maxLength: 250 },
                  )}
                {field(
                  "rate",
                  "Starting rate in USD · blank for negotiable",
                  "number",
                  { min: 1, max: 100000, required: false },
                )}
                {field("usual", "Usual availability")}
                {field(
                  "earliest",
                  "Earliest start · optional, Harare time",
                  "datetime-local",
                  { required: false },
                )}
                {field("frequency", "Matching job alerts", [
                  "Immediate",
                  "Daily",
                  "Off",
                ])}
                {tick("quick", "Notify me about Quick Jobs when available")}
                <small>
                  Live availability starts off. Set a session in Find Work.
                </small>
              </>
            ) : (
              <>
                {field("interests", "Services you typically hire for")}
                {tick("notifications", "Notify me about incoming offers")}
              </>
            )}
          </>
        )}
        {step === 3 && (
          <>
            <h3>Public profile</h3>
            {displayPhoto && (
              <img src={displayPhoto} className="avatar big" alt="Preview" />
            )}
            <strong>
              {v.display} · {v.city} · {v.area}
            </strong>
            <div>
              {pro ? v.title : v.business ? v.company : "Individual client"} ·{" "}
              {v.mode}
            </div>
            <div className="pre">{v.description}</div>
            {pro ? (
              <>
                <div className="pre">{v.services}</div>
                <div>{v.categories.join(" · ")}</div>
                <div>{v.skills.join(" · ")}</div>
                <div>
                  {v.areas} · {v.rate ? "US$" + v.rate : "Negotiable"}
                </div>
                <div>
                  {v.experience} · {v.languages} · {v.usual}
                </div>
                <Rating id={me._id} />
              </>
            ) : (
              v.business && <p>{v.companyBio}</p>
            )}
            <small>
              Private · {v.given} {v.surname} · {me.email} {v.phone}
            </small>
            <div className="row">
              {steps.slice(0, 3).map((t, i) => (
                <button type="button" key={t} onClick={() => go(i)}>
                  Edit {t.toLowerCase()}
                </button>
              ))}
            </div>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="row">
          {step > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => save(step - 1)}
            >
              Back
            </button>
          )}
          <button className="btn" disabled={busy}>
            {step === 3 ? "Finish setup" : "Continue"} <ArrowRight size={17} />
          </button>
        </div>
        <small>
          Continue saves your progress. Leave exact addresses and contacts out
          of public fields.
        </small>
      </form>
      {pro && [1, 3].includes(step) && (
        <Portfolio items={me.portfolio} edit={step === 1} />
      )}
    </section>
  );
}
export function Preferences() {
  const { me, run, mailReady } = useApp(),
    p = me.roles?.provider,
    c = me.roles?.client;
  return (
    <>
      <div className="row">
        {["provider", "client"].map((r) => (
          <L key={r} to={"/onboard/" + r}>
            {me.roles?.[r]
              ? "Edit " + r + " profile"
              : r === "provider"
                ? "Also offer services"
                : "Also hire"}
          </L>
        ))}
      </div>
      <Form
        cls="panel"
        submit={(v) =>
          run("preferences", {
            ...v,
            quick: !!v.quick,
            notifications: !!v.notifications,
            emailAlerts: !!v.emailAlerts,
            sound: !!v.sound,
          })
        }
      >
        <h3>Notification settings</h3>
        {p && (
          <>
            <F
              t="Standard matches"
              n="frequency"
              v={p.frequency}
              options={["Immediate", "Daily", "Off"]}
            />
            <label>
              <input type="checkbox" name="quick" defaultChecked={p.quick} />{" "}
              Quick Job alerts while available
            </label>
          </>
        )}
        {c && (
          <label>
            <input
              type="checkbox"
              name="notifications"
              defaultChecked={c.notifications}
            />{" "}
            Offer notifications
          </label>
        )}
        {mailReady && me.emailConfirmed && (
          <label>
            <input
              type="checkbox"
              name="emailAlerts"
              defaultChecked={me.emailAlerts}
            />{" "}
            Activity emails
          </label>
        )}
        <label>
          <input type="checkbox" name="sound" defaultChecked={me.sound} /> Sound
          for new alerts in the active tab
        </label>
      </Form>
    </>
  );
}
