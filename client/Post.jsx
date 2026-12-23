import React, { useState, useRef } from "react";
import { useParams, Link as L } from "react-router-dom";
import { useApp, read, Form, F, Upload, Terms, fields, money } from "./ui.jsx";
import { Gate, Assistant, localDate } from "./Onboarding.jsx";
export function Post() {
  const { me, run, listings, categories, loc, say } = useApp(),
    { kind: mode, id } = useParams();
  const original = listings.find((l) => l._id === id && l.userID === me._id);
  const service = id ? original?.kind === "service" : mode === "service",
    kind = service ? "service" : "request",
    role = service ? "provider" : "client";
  const params = new URLSearchParams(loc.search);
  const d = (!id && me.composer?.[kind]) || {};
  const [urgent, toggle] = useState(
    !service &&
      (params.has("quick") ||
        (!params.has("standard") &&
          (mode === "urgent" || !!original?.urgent || d.urgent === "true"))),
  );
  const [site, locate] = useState(
    (d.location ||
      (original
        ? original.remote
          ? "Remote"
          : "On site"
        : urgent
          ? "On site"
          : "Remote")) === "On site",
  );
  const [count, change] = useState(original?.packages?.length || +d.count || 1),
    ref = useRef(),
    [preview, show] = useState();
  if (!me.roles?.[role]) return <Gate role={role} />;
  if (id && (!original || original.awarded))
    return <p>This listing is unavailable for editing.</p>;
  const profile = me.roles[role],
    val = (k) => d[k] ?? original?.[k] ?? "";
  function capture() {
    const data = fields(ref.current.querySelector("form"));
    delete data.cover;
    return { ...data, count: String(count), urgent: String(urgent) };
  }
  async function submit(b) {
    if (
      id &&
      !service &&
      !confirm("Replace this brief and cancel all outstanding proposals?")
    )
      return;
    await run(
      "listing",
      {
        ...b,
        kind,
        urgent,
        edit: id,
        remote: !site,
        cover: await read(b.cover),
        packages: Array.from({ length: count }, (_, i) =>
          Object.fromEntries(
            [
              "title",
              "price",
              "shortDesc",
              "deliveryTime",
              "revisionNumber",
            ].map((k) => [k, b[k + i]]),
          ),
        ),
      },
      (x) => "/item/" + x.id,
      "Published",
    );
  }
  function apply(k, x) {
    if (k === "categories") {
      k = "category";
      x = x.find((c) => categories.includes(c));
      if (!x) {
        say("Choose a supported category");
        return false;
      }
    }
    const el = ref.current.querySelector('[name="' + k + '"]');
    if (el.value && !confirm("Replace the current " + k + "?")) return false;
    el.value = Array.isArray(x) ? x.join(", ") : x;
    show(null);
  }
  return (
    <section className="narrow" ref={ref}>
      <div className="eyebrow">
        <span />
        {service ? "MY SERVICES" : "HIRE"} · ZIMBABWE
      </div>
      <h1>
        {id
          ? service
            ? "Edit service"
            : "Update job"
          : service
            ? "List a service"
            : urgent
              ? "Find someone now"
              : "Post a job"}
      </h1>
      {!service && (
        <div className="row">
          {["Standard", "Quick Job"].map((n, i) => (
            <button
              key={n}
              className={"chip " + (urgent === !!i ? "active" : "")}
              onClick={() => {
                toggle(!!i);
                show(null);
              }}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      <p>
        {service
          ? "Offer one to three packages with clear prices and scope."
          : urgent
            ? "Get offers from available providers. Only your confirmation starts an order."
            : "Compare proposals and invite providers. All dates use Harare time."}
      </p>
      {id && !service && (
        <p>
          Updating this job cancels pending offers and reopens it under the new
          terms.
        </p>
      )}
      <Form cls="panel" button="Publish" submit={submit}>
        <small>
          Public listing · omit contact details, exact addresses and private
          files.
        </small>
        {!service && <Assistant role="client" apply={apply} />}
        <F
          n="title"
          t={urgent ? "Task" : "Title"}
          v={val("title")}
          minLength={5}
          maxLength={120}
        />
        <F
          n="description"
          type="area"
          t={service ? "Description" : "Deliverables"}
          v={val("description")}
          minLength={15}
          maxLength={3000}
        />
        <F
          n="category"
          t="Category"
          options={categories}
          v={val("category") || profile.categories?.[0]}
        />
        <F
          n="skills"
          t={service ? "Skills" : "Required skills"}
          optional
          placeholder="Separate with commas"
          v={
            d.skills ??
            original?.skills?.join(", ") ??
            profile.skills?.join(", ")
          }
        />
        {!service && (
          <details>
            <summary>Preferences and budget range</summary>
            <F
              n="preferred"
              t="Preferred skills"
              optional
              v={d.preferred ?? original?.preferred?.join(", ")}
            />
            <F
              n="experience"
              t="Experience preference"
              optional
              v={val("experience")}
            />
            <F
              n="minPrice"
              t="Minimum budget (USD)"
              optional
              type="number"
              min={1}
              v={val("minPrice")}
            />
          </details>
        )}
        <div className="duo">
          <F
            n="location"
            t="Work arrangement"
            options={["Remote", "On site"]}
            v={site ? "On site" : "Remote"}
            onChange={(e) => locate(e.target.value === "On site")}
          />
          <F n="city" t="City" v={val("city") || profile.city} />
        </div>
        {site && !service && (
          <F n="area" t="Approximate area" v={val("area") || profile.area} />
        )}
        <Upload t={service ? "Cover image" : "Public reference image"} />
        {service ? (
          <>
            {Array.from({ length: count }, (_, i) => {
              const pkg = original?.packages[i];
              return (
                <fieldset key={i}>
                  <legend>Package {i + 1}</legend>
                  <F
                    n={"title" + i}
                    t="Name"
                    v={
                      d["title" + i] ||
                      pkg?.title ||
                      ["Basic", "Standard", "Premium"][i]
                    }
                  />
                  <F
                    n={"shortDesc" + i}
                    t="Deliverables"
                    maxLength={450}
                    v={d["shortDesc" + i] || pkg?.shortDesc}
                  />
                  <Terms
                    i={i}
                    pkg={
                      pkg || {
                        price: d["price" + i],
                        deliveryTime: d["deliveryTime" + i],
                        revisionNumber: d["revisionNumber" + i],
                      }
                    }
                  />
                </fieldset>
              );
            })}
            <div className="row">
              {count < 3 && (
                <button type="button" onClick={() => change(count + 1)}>
                  Add package
                </button>
              )}
              {count > 1 && (
                <button type="button" onClick={() => change(count - 1)}>
                  Remove last
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="duo">
              <F
                n="price"
                t={urgent ? "Proposed price (USD)" : "Budget ceiling (USD)"}
                type="number"
                min={1}
                v={val("price")}
              />
              <F
                n="start"
                t="Start · Harare time"
                type="datetime-local"
                optional={!urgent}
                v={d.start || localDate(original?.start)}
              />
            </div>
            {urgent ? (
              <>
                <div className="duo">
                  <F
                    n="end"
                    t="Latest start · optional"
                    type="datetime-local"
                    optional
                    v={d.end || localDate(original?.end)}
                  />
                  <F
                    n="duration"
                    t="Duration (minutes)"
                    type="number"
                    min={5}
                    max={1440}
                    v={val("duration") || 60}
                  />
                </div>
                <F
                  n="expiry"
                  t="Offers expire · defaults to start"
                  type="datetime-local"
                  optional
                  v={
                    d.expiry ||
                    (original?.urgent ? localDate(original.deadline) : "")
                  }
                />
              </>
            ) : (
              <F
                n="deadline"
                t="Proposals close"
                type="date"
                v={d.deadline || localDate(original?.deadline).slice(0, 10)}
              />
            )}
          </>
        )}
        <div className="row">
          <button type="button" onClick={() => show(capture())}>
            Preview
          </button>
          {!id && (
            <button
              type="button"
              onClick={() =>
                run(
                  "draft",
                  { kind, fields: capture() },
                  null,
                  "Draft saved. Reattach your image on return.",
                )
              }
            >
              Save draft
            </button>
          )}
        </div>
        {preview && (
          <div className="inset">
            <h3>{preview.title}</h3>
            <p className="pre">{preview.description}</p>
            {preview.location} · {preview.city} · {preview.category}
            <p>{preview.skills}</p>
            {service ? (
              Array.from({ length: count }, (_, i) => (
                <p key={i}>
                  {preview["title" + i]} · {money(preview["price" + i])} ·{" "}
                  {preview["deliveryTime" + i]} days ·{" "}
                  {preview["revisionNumber" + i]} revisions
                  <br />
                  {preview["shortDesc" + i]}
                </p>
              ))
            ) : (
              <p>
                {money(preview.price)} · {preview.start || preview.deadline} CAT
              </p>
            )}
            <button type="button" onClick={() => show(null)}>
              Edit
            </button>
          </div>
        )}
      </Form>
    </section>
  );
}
