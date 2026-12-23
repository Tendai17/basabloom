import { PDFDocument, PDFString, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import regular from "./fonts/dm-450.ttf?url";
import bold from "./fonts/dm-750.ttf?url";
import { linkFor, types, usd, termsLabel, today } from "./records.js";

const ink = rgb(0.065, 0.24, 0.204),
  teal = rgb(0.065, 0.45, 0.34),
  muted = rgb(0.31, 0.39, 0.36),
  light = rgb(0.925, 0.966, 0.935),
  lime = rgb(0.76, 0.98, 0.45);
const labelDate = (value) =>
  new Date(value + "T12:00:00Z").toLocaleDateString("en-GB", {
    dateStyle: "long",
    timeZone: "Africa/Harare",
  });
const width = 595,
  height = 842,
  left = 42,
  right = width - left;
async function bytes(url) {
  const r = await fetch(url);
  if (!r.ok)
    throw Error("Document assets unavailable. Reconnect and reload the app.");
  return r.arrayBuffer();
}
export async function makePdf(doc) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [body, strong, logo] = await Promise.all([
    bytes(regular).then((b) => pdf.embedFont(b, { subset: true })),
    bytes(bold).then((b) => pdf.embedFont(b, { subset: true })),
    bytes(import.meta.env.BASE_URL + "192.png").then((b) => pdf.embedPng(b)),
  ]);
  const title = types[doc.type];
  pdf.setTitle("BasaBloom • " + title + " • " + doc.service);
  pdf.setCreator("BasaBloom");
  const ref = doc.id.slice(0, 8).toUpperCase();
  let page, y;
  function text(value, x, top, size, font = body, color = ink) {
    page.drawText(value, { x, y: height - top, size, font, color });
  }
  function endText(value, top, size, font = body, color = muted) {
    text(
      value,
      right - font.widthOfTextAtSize(value, size),
      top,
      size,
      font,
      color,
    );
  }
  function rect(x, top, w, h, color) {
    page.drawRectangle({ x, y: height - top - h, width: w, height: h, color });
  }
  function addPage() {
    page = pdf.addPage([width, height]);
    rect(0, 0, width, 7, ink);
    rect(left, 0, 72, 7, lime);
    page.drawImage(logo, { x: left, y: height - 68, width: 35, height: 35 });
    text("BasaBloom", left + 43, 58, 21, strong);
    endText(title.toUpperCase() + "   /   " + ref, 46, 10, strong, teal);
    endText("Prepared " + labelDate(today()), 63, 10);
    rect(left, 86, right - left, 1, light);
    y = 123;
  }
  function room(h) {
    if (y + h > 765) addPage();
  }
  function block(
    value,
    size = 12,
    font = body,
    color = ink,
    max = right - left,
  ) {
    const step = Math.ceil(size * 1.48);
    for (const paragraph of value
      .normalize("NFC")
      .replace(/\r\n?/g, "\n")
      .split("\n")) {
      const lines = [];
      let line = "";
      for (let word of paragraph.trim().split(/\s+/)) {
        const next = line ? line + " " + word : word;
        if (font.widthOfTextAtSize(next, size) <= max) {
          line = next;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const letter of word) {
          if (font.widthOfTextAtSize(line + letter, size) > max) {
            lines.push(line);
            line = "";
          }
          line += letter;
        }
      }
      lines.push(line);
      for (const row of lines) {
        room(step);
        text(row, left, y, size, font, color);
        y += step;
      }
    }
  }
  function section(label, value) {
    room(56);
    text(label.toUpperCase(), left, y, 10, strong, teal);
    y += 23;
    block(value);
    y += 16;
  }
  addPage();
  text(title.toUpperCase(), left, y, 11, strong, teal);
  y += 36;
  block(doc.project || doc.service, 26, strong);
  if (doc.project) block(doc.service, 14, strong, teal);
  y += 4;
  if (doc.provider) section("Prepared by", doc.provider);
  const stats =
    doc.type === "brief"
      ? [
          ["Budget", usd(doc.budget)],
          ["Target date", labelDate(doc.due)],
        ]
      : doc.type === "service"
        ? [
            [
              "Starting from",
              usd(Math.min(...doc.packages.map((p) => p.price))),
            ],
            ["Packages", String(doc.packages.length)],
          ]
        : [
            ["Quote", usd(doc.price)],
            [
              "Delivery",
              doc.days +
                (doc.days === 1 ? " day" : " days") +
                " · " +
                doc.revisions +
                (doc.revisions === 1 ? " revision" : " revisions"),
            ],
          ];
  room(105);
  rect(left, y - 10, right - left, 74, light);
  stats.forEach(([name, v], i) => {
    const x = left + 17 + i * 235;
    text(name.toUpperCase(), x, y + 13, 10, strong, teal);
    text(v, x, y + 40, 16, strong);
  });
  y += 96;
  if (doc.location) section("Location", doc.location);
  section(
    doc.type === "brief" ? "Project details" : "Scope of work",
    doc.description,
  );
  for (const p of doc.packages || []) {
    room(100);
    block(p.name, 16, strong);
    block(termsLabel(p), 11, strong, teal);
    block(p.scope);
    y += 18;
  }
  if (doc.ref) section("In response to", doc.ref.slice(0, 8).toUpperCase());
  room(130);
  rect(left, y, 32, 3, teal);
  y += 23;
  block(
    "Confirm scope, timing and payment terms together before work starts. This document is a planning record and does not confirm payment.",
    10,
    body,
    muted,
  );
  y += 4;
  const button =
    doc.type === "brief"
      ? "Reply with a quote"
      : doc.type === "service"
        ? "Choose a package"
        : "Open in BasaBloom";
  const bottom = height - y - 34;
  rect(left, y, 156, 34, ink);
  text(button, left + 18, y + 21, 12, strong, lime);
  text(
    "Open this " + title.toLowerCase() + " in BasaBloom",
    left + 170,
    y + 21,
    10,
    body,
    muted,
  );
  const action = pdf.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [left, bottom, left + 156, bottom + 34],
    Border: [0, 0, 0],
    A: { S: "URI", URI: PDFString.of(linkFor(doc)) },
  });
  page.node.addAnnot(pdf.context.register(action));
  pdf.getPages().forEach((p, i) => {
    page = p;
    rect(left, 785, right - left, 1, light);
    text("BasaBloom   /   Zimbabwe", left, 807, 10, strong, teal);
    text("tendai17.github.io/basabloom", 220, 807, 10, body, muted);
    endText("Page " + (i + 1) + " of " + pdf.getPageCount(), 807, 10);
  });
  return new Blob([await pdf.save()], { type: "application/pdf" });
}
