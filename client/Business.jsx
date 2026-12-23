import React, { useState } from "react";
import {
  ArrowRight,
  Download,
  FileText,
  Copy,
  Share2,
  Heart,
  Check,
  Plus,
} from "lucide-react";
import {
  allRecords,
  decodeLink,
  download,
  linkFor,
  path,
  saveRecord,
  stages,
  termsLabel,
  today,
  types,
  usd,
  validate,
  write,
} from "./records.js";

const view = (id) => path("view", { id });
const formFor = (type) => (type === "service" ? "sell" : type);
const find = (id) => allRecords().find((e) => e.doc.id === id);
const newId = () => crypto.randomUUID();
const price = (doc) =>
  doc.budget
    ? usd(doc.budget) + " budget · " + doc.due
    : doc.price
      ? termsLabel(doc)
      : "From " + usd(Math.min(...doc.packages.map((p) => p.price)));
const privacy =
  "PDFs include a link. Anyone with it can read, change or forward a copy. Leave out sensitive information.";
async function exportPdf(doc) {
  const { makePdf } = await import("./documents.js");
  download("BasaBloom-" + doc.type + ".pdf", await makePdf(doc));
}
function Terms({ values = {}, prefix = "" }) {
  return (
    <div className="trio">
      {[
        ["price", "Price (USD)", 1, 1000000],
        ["days", "Days", 1, 365],
        ["revisions", "Revisions", 0, 20],
      ].map(([name, label, min, max]) => (
        <label key={name}>
          {label}
          <input
            required
            type="number"
            min={min}
            max={max}
            name={prefix + name}
            defaultValue={values[name] ?? (name === "revisions" ? 1 : "")}
          />
        </label>
      ))}
    </div>
  );
}
function Missing() {
  return (
    <div className="empty">
      <h1>Document unavailable</h1>
      <p>
        Open a saved document on the original device or ask the sender for the
        full link.
      </p>
      <a href={path("workspace")}>Go to workspace →</a>
    </div>
  );
}
export function Editor({ services, params, route, title }) {
  const type = route === "sell" ? "service" : route;
  const brief = type === "brief",
    sell = type === "service";
  const original = find(params.get("copy"))?.doc;
  const parentId = original?.ref || params.get("ref");
  const parent = find(parentId)?.doc;
  const pack = parent?.packages?.[Number(params.get("package"))];
  const [count, setCount] = useState(original?.packages?.length || 1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState(null);
  const [id, setId] = useState(newId);
  if (
    (params.has("copy") && original?.type !== type) ||
    (params.has("ref") &&
      (!parent || parent.type !== (brief ? "service" : "brief") || sell))
  )
    return <Missing />;
  const skill =
    original?.service ||
    parent?.service ||
    params.get("service") ||
    "Logo design";
  const copy = {
    brief:
      "Tell professionals what you need, how much you can spend and when you need it. Share your brief to collect quotes.",
    service:
      "Build a service card your customers can open and use to request a quote. Add up to three packages.",
    quote:
      "Give your client a clear price, scope and delivery time. Send the finished quote back by link.",
  };
  function changed() {
    if (exported) {
      setExported(null);
      setId(newId());
    }
    setError("");
  }
  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const pdf = event.nativeEvent.submitter?.value === "pdf";
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const terms = (p = "") => ({
      price: +data[p + "price"],
      days: +data[p + "days"],
      revisions: +data[p + "revisions"],
    });
    try {
      const doc = validate({
        ...data,
        id,
        type,
        ref: parent?.id,
        project: brief ? data.project : parent?.project || original?.project,
        service: parent?.service || data.service,
        budget: +data.budget,
        ...terms(),
        packages: Array.from({ length: count }, (_, i) => ({
          name: data[i + "name"],
          scope: data[i + "scope"],
          ...terms(i),
        })),
      });
      if (pdf) {
        await exportPdf(doc);
        setExported(doc);
        return;
      }
      saveRecord(doc);
      location.assign(view(doc.id));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="planner">
      <div>
        <div className="eyebrow">
          <FileText size={18} />
          {types[type].toUpperCase()}
        </div>
        <h1>{original ? "Create a revised copy" : title}</h1>
        <p>{copy[type]}</p>
        {parent && (
          <div className="panel reference">
            <small>Responding to {types[parent.type].toLowerCase()}</small>
            <h3>{parent.project || parent.service}</h3>
            <b>{parent.provider || price(parent)}</b>
            <p className="pre">{parent.description}</p>
            <small>{parent.location}</small>
          </div>
        )}
        <small>Saved records stay in this browser. {privacy}</small>
        {!brief && (
          <p>
            <a href={path(sell ? "quote" : "sell")}>
              {sell ? "Create a quote" : "Make a service card"} →
            </a>
          </p>
        )}
      </div>
      <form onSubmit={submit} onChange={changed} className="stack">
        <label>
          Service
          <select name="service" defaultValue={skill} disabled={!!parent}>
            {parent && <option>{parent.service}</option>}
            {!parent &&
              services.map(([name, , items]) => (
                <optgroup label={name} key={name}>
                  {items.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </optgroup>
              ))}
          </select>
        </label>
        {brief && (
          <label>
            Project name (optional)
            <input
              name="project"
              maxLength={90}
              defaultValue={original?.project}
              placeholder="e.g. Spring catalogue launch"
            />
          </label>
        )}
        {!brief && (
          <label>
            Provider or business name
            <input
              name="provider"
              maxLength={80}
              required
              defaultValue={original?.provider}
            />
          </label>
        )}
        <label>
          {brief
            ? "Project details"
            : sell
              ? "What you offer"
              : "Scope of work"}
          <textarea
            name="description"
            rows={5}
            maxLength={3000}
            required
            defaultValue={
              original?.description ||
              (pack
                ? pack.name + " — " + pack.scope + "\n" + termsLabel(pack)
                : "")
            }
            placeholder={
              brief
                ? "Describe the work, deliverables and any requirements."
                : "List deliverables, what’s included and any exclusions."
            }
          />
        </label>
        {brief && (
          <div className="duo">
            <label>
              Budget (USD)
              <input
                name="budget"
                type="number"
                min="1"
                max="1000000"
                required
                placeholder="100"
                defaultValue={original?.budget || pack?.price}
              />
            </label>
            <label>
              Target date
              <input
                name="due"
                type="date"
                min={today()}
                max="9999-12-31"
                required
                defaultValue={original?.due}
              />
            </label>
          </div>
        )}
        {(brief || sell) && (
          <label>
            Location
            <input
              maxLength={120}
              name="location"
              required
              placeholder="Remote or city in Zimbabwe"
              defaultValue={original?.location || parent?.location}
            />
          </label>
        )}
        {sell ? (
          <>
            {Array.from({ length: count }, (_, i) => {
              const prev = original?.packages?.[i];
              return (
                <fieldset key={i}>
                  <legend>Package {i + 1}</legend>
                  <label>
                    Package name
                    <input
                      required
                      name={i + "name"}
                      maxLength={50}
                      defaultValue={prev?.name}
                      placeholder="Standard"
                    />
                  </label>
                  <label>
                    Included work
                    <textarea
                      name={i + "scope"}
                      required
                      maxLength={300}
                      defaultValue={prev?.scope}
                    />
                  </label>
                  <Terms values={prev} prefix={String(i)} />
                </fieldset>
              );
            })}
            <div className="row">
              {count < 3 && (
                <button
                  type="button"
                  onClick={() => {
                    changed();
                    setCount(count + 1);
                  }}
                >
                  <Plus size={17} /> Add package
                </button>
              )}
              {count > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    changed();
                    setCount(count - 1);
                  }}
                >
                  Remove last package
                </button>
              )}
            </div>
          </>
        ) : (
          !brief && <Terms values={original} />
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="btn">
          Save & review <ArrowRight size={17} />
        </button>
        <button className="outline" disabled={busy} value="pdf">
          <Download size={17} /> Download {types[type].toLowerCase()} PDF
        </button>
        {exported && (
          <small role="status">
            PDF prepared. Use Save & review to keep a copy in this workspace.
          </small>
        )}
      </form>
    </section>
  );
}
function Share({ doc }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const url = linkFor(doc);
  async function act(action) {
    setStatus("");
    try {
      if (action === "pdf") {
        setBusy(true);
        await exportPdf(doc);
        setStatus("PDF prepared.");
      } else if (action === "share")
        await navigator.share({ title: "BasaBloom · " + doc.service, url });
      else {
        await navigator.clipboard.writeText(url);
        setStatus("Link copied. Send it directly to your contact.");
      }
    } catch (e) {
      if (e.name !== "AbortError")
        setStatus(
          action === "pdf"
            ? "PDF unavailable. Reload online and try again."
            : "Use Show link to copy manually.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack share">
      <div className="row">
        <button className="btn" onClick={() => act("copy")}>
          <Copy size={16} /> Copy link
        </button>
        {navigator.share && (
          <button className="outline" onClick={() => act("share")}>
            <Share2 size={16} /> Share
          </button>
        )}
        <button className="outline" disabled={busy} onClick={() => act("pdf")}>
          <Download size={17} /> Download PDF
        </button>
      </div>
      {status && <small role="status">{status}</small>}
      <small>
        {privacy}{" "}
        {url.length > 2000 &&
          "Some apps shorten long links. Send the PDF if needed."}
      </small>
      <details>
        <summary>Show link</summary>
        <input
          readOnly
          aria-label="Document link"
          value={url}
          onFocus={(e) => e.target.select()}
        />
      </details>
    </div>
  );
}
function Comparison({ doc, records }) {
  const quotes = records
    .map((e) => e.doc)
    .filter(
      (q) =>
        q.type === "quote" && q.ref === doc.id && q.service === doc.service,
    )
    .sort((a, b) => a.price - b.price);
  return (
    <>
      <h2>Compare quotes</h2>
      {!quotes.length && (
        <p>
          Share this brief with providers. Save their reply links here to
          compare quotes.
        </p>
      )}
      {quotes.map((q) => {
        const diff = q.price - doc.budget;
        return (
          <div className="line" key={q.id}>
            <div>
              <h3>{q.provider}</h3>
              {price(q)}
              <br />
              <small>
                {diff === 0
                  ? "On budget"
                  : usd(Math.abs(diff)) +
                    (diff > 0 ? " over" : " under") +
                    " budget"}
                {records.some(
                  (e) => e.doc.type === "selection" && e.doc.ref === q.id,
                ) && " · Selected"}
              </small>
            </div>
            <a href={view(q.id)}>Review quote →</a>
          </div>
        );
      })}
    </>
  );
}
export function Viewer({ params }) {
  const [hash, setHash] = useState(location.hash);
  React.useEffect(() => {
    const update = () => setHash(location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const [error, setError] = useState("");
  const records = allRecords();
  let doc;
  try {
    doc = hash
      ? decodeLink(hash)
      : records.find((e) => e.doc.id === params.get("id"))?.doc;
  } catch {
    return <Missing />;
  }
  if (!doc) return <Missing />;
  const saved = records.find((e) => e.doc.id === doc.id);
  if (hash && saved && JSON.stringify(saved.doc) !== JSON.stringify(doc))
    return (
      <div className="empty">
        This link conflicts with a saved document.{" "}
        <a href={view(doc.id)}>Open the saved copy</a>
      </div>
    );
  const parent = records.find((e) => e.doc.id === doc.ref)?.doc;
  const selection = records.find(
    (e) => e.doc.type === "selection" && e.doc.ref === doc.id,
  );
  const own = saved?.source === "mine";
  function respond(route, index) {
    try {
      saveRecord(doc, "shared");
      if (!route) {
        location.replace(view(doc.id));
        return;
      }
      if (route === "selection") {
        const choice = saveRecord({
          ...doc,
          type: "selection",
          ref: doc.id,
          id: newId(),
        });
        location.assign(view(choice.doc.id));
        return;
      }
      location.assign(
        path(route, {
          ref: doc.id,
          ...(index != null ? { package: index } : {}),
        }),
      );
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div className="narrow document" key={doc.id}>
      <a href={path("workspace")}>← Workspace</a>
      <div className="panel">
        <div className="eyebrow">
          <span />
          {types[doc.type].toUpperCase()} · {doc.id.slice(0, 8).toUpperCase()}
        </div>
        <h1>{doc.project || doc.service}</h1>
        {doc.project && <p>{doc.service}</p>}
        {doc.provider && <h3>{doc.provider}</h3>}
        <b className="green">{price(doc)}</b>
        {doc.location && <p>{doc.location}</p>}
        <p className="pre">{doc.description}</p>
        {doc.packages?.map((pack, i) => (
          <div className="package" key={i}>
            <h3>{pack.name}</h3>
            <b>{termsLabel(pack)}</b>
            <p className="pre">{pack.scope}</p>
            <button onClick={() => respond("brief", i)}>
              Request this package <ArrowRight size={16} />
            </button>
          </div>
        ))}
        {doc.ref && (
          <p>
            {parent ? (
              <a href={view(parent.id)}>
                Open original {types[parent.type].toLowerCase()} →
              </a>
            ) : (
              "In response to " + doc.ref.slice(0, 8).toUpperCase()
            )}
          </p>
        )}
        {doc.type === "selection" && (
          <p>
            Confirm this selection directly with the provider before work
            begins. It does not confirm a booking or payment.
          </p>
        )}
        <div className="row">
          {hash ? (
            <button className="btn" onClick={() => respond()}>
              Save to workspace
            </button>
          ) : (
            <small>
              <Check size={15} /> Saved on this device
            </small>
          )}
          {doc.type === "brief" && (
            <button className="outline" onClick={() => respond("quote")}>
              Reply with quote
            </button>
          )}
          {doc.type === "quote" &&
            !own &&
            (selection ? (
              <a href={view(selection.doc.id)}>View selection →</a>
            ) : (
              <button className="outline" onClick={() => respond("selection")}>
                Select quote
              </button>
            ))}
          {own && doc.type !== "selection" && (
            <a href={path(formFor(doc.type), { copy: doc.id })}>
              Revise a copy
            </a>
          )}
        </div>
        {hash && (
          <p>
            Shared copy · Verify details with the sender. Responding saves the
            document to this browser.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <Share doc={doc} />
      </div>
      {doc.type === "brief" && <Comparison doc={doc} records={records} />}
    </div>
  );
}
export function Workspace() {
  const [records, setRecords] = useState(allRecords);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  function update(entry, stage) {
    if (
      !stage &&
      !confirm(
        "Delete this document from this browser? Shared copies will remain available.",
      )
    )
      return;
    try {
      write("doc." + entry.doc.id, stage ? { ...entry, stage } : null);
      setRecords(allRecords());
    } catch (e) {
      setError(e.message);
    }
  }
  const shown = records.filter(
    ({ doc, stage }) =>
      (!filter || doc.type === filter) &&
      [
        doc.project,
        doc.service,
        doc.provider,
        doc.description,
        stage,
        doc.location,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  return (
    <>
      <div className="intro">
        <div className="eyebrow">
          <span /> ON THIS DEVICE
        </div>
        <h1>My workspace</h1>
        <p>
          Saved in this browser only. Download a PDF to keep a separate copy.
          Status changes are private.
        </p>
        <div className="row">
          <a href={path("brief")} className="btn">
            <Plus size={17} /> New brief
          </a>
          <a className="outline" href={path("sell")}>
            Service card
          </a>
          <a className="outline" href={path("quote")}>
            New quote
          </a>
          <a href={path("services", { saved: 1 })}>
            <Heart size={17} /> Saved skills
          </a>
        </div>
      </div>
      <div className="filters">
        <input
          type="search"
          placeholder="Search documents or status"
          aria-label="Search documents"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Document type"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All documents</option>
          {Object.entries(types).map(([type, label]) => (
            <option key={type} value={type}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
      {!shown.length && (
        <div className="empty">
          {records.length
            ? "No matching documents."
            : "Create a document or save a shared link to see it here."}
        </div>
      )}
      <div className="cards">
        {shown.map((entry) => {
          const { doc, stage } = entry;
          return (
            <div key={doc.id} className="panel record">
              <div className="eyebrow">
                {types[doc.type]} ·{" "}
                {entry.source === "shared" ? "Received" : "Created"}
              </div>
              <h3>
                <a href={view(doc.id)}>
                  {doc.project || doc.service} <ArrowRight size={18} />
                </a>
              </h3>
              <strong>{doc.provider}</strong>
              <p>{price(doc)}</p>
              <p className="excerpt">{doc.description}</p>
              <div className="split">
                <select
                  aria-label="Status"
                  value={stage}
                  onChange={(e) => update(entry, e.target.value)}
                >
                  {stages.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button onClick={() => update(entry, null)}>Delete</button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
