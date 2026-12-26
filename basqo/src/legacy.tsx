import { useState } from "react";
import { z } from "zod";
const label = z.string().trim().min(1).max(120);
const base = z.object({
  id: z.uuid(),
  service: label,
  description: z.string().min(1).max(3000),
});
const old = z
  .array(
    z.discriminatedUnion("type", [
      base.extend({
        type: z.literal("brief"),
        location: label,
        due: z.iso.date(),
        budget: z.number().int().positive().max(1000000),
      }),
      base.extend({
        type: z.enum(["quote", "selection"]),
        provider: label,
        price: z.number().int().positive().max(1000000),
        days: z.number().int().min(1).max(365),
        revisions: z.number().int().min(0).max(20),
      }),
    ]),
  )
  .max(1000);
export default function Legacy({
  save,
}: {
  save: (d: Record<string, unknown>) => void;
}) {
  const [docs, set] = useState<z.infer<typeof old>>([]),
    [msg, error] = useState("");
  return (
    <details className="card">
      <summary>Import BasaBloom documents</summary>
      <p>
        The old site stores records on the original browser. When its transfer
        page is available, export JSON there first. Review each document before
        saving it as a private draft. Original quotes do not create an
        agreement.
      </p>
      <input
        type="file"
        aria-label="Choose JSON"
        accept=".json"
        onChange={async (e) => {
          set([]);
          error("");
          try {
            const f = e.target.files?.[0];
            if (!f || f.size > 2000000) throw Error();
            const raw = z
              .array(z.object({ type: z.string() }).passthrough())
              .max(1000)
              .parse(JSON.parse(await f.text()));
            const items = old.parse(raw.filter((d) => d.type !== "service"));
            set(items);
            error(
              items.length +
                " supported records. Service cards remain on the original site.",
            );
          } catch {
            error("Choose a valid export under 2 MB.");
          }
        }}
      />
      <p role="status">{msg}</p>
      {docs.map((d) => (
        <details key={d.id}>
          <summary>
            {d.type} · {d.service}
          </summary>
          <p>{d.description}</p>
          <button
            onClick={() => {
              if (confirm("Save a private draft for editing?"))
                save({
                  kind: "standard",
                  draft: true,
                  title: d.service,
                  scope: d.description,
                  category: "Other",
                  mode: d.type === "brief" ? "On-site" : "Remote",
                  area: d.type === "brief" ? d.location : "Remote",
                  cents: d.type === "brief" ? d.budget : d.price,
                  delivery: d.type === "brief" ? d.due : d.days + " days",
                  revisions: d.type === "brief" ? 0 : d.revisions,
                });
            }}
          >
            Save as draft
          </button>
        </details>
      ))}
    </details>
  );
}
