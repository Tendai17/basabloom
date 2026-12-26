import { PDFDocument, rgb, PDFName, PDFString } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFileSync } from "node:fs";
import { date, money, type Terms } from "./src/shared.ts";
type Item = {
  id: string;
  created: string;
  status: string;
  terms: Terms;
  scope?: string;
  delivery?: string;
  cents?: number;
  expires?: string;
};
export async function documentPDF(
  label: string,
  item: Item,
  names: string[],
  url: string,
) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [body, bold] = await Promise.all(
    ["body", "bold"].map((n) =>
      pdf.embedFont(readFileSync("fonts/" + n + ".ttf")),
    ),
  );
  const ink = rgb(0.13, 0.11, 0.21),
    violet = rgb(0.35, 0.21, 0.87),
    t = item.terms;
  const icon = await pdf.embedPng(readFileSync("public/180.png"));
  function add() {
    const page = pdf.addPage([595, 842]);
    page.drawImage(icon, { x: 44, y: 775, width: 28, height: 28 });
    page.drawText("basqo", { x: 79, y: 780, font: bold, size: 22, color: ink });
    page.drawText(
      label.toUpperCase() + "   /   " + item.id.slice(0, 8).toUpperCase(),
      { x: 332, y: 781, font: bold, size: 12, color: violet },
    );
    return page;
  }
  let page = add(),
    y = 735;
  function paragraph(value: string, size = 12, strong = false) {
    const font = strong ? bold : body;
    function line(s: string) {
      if (y < 80) {
        page = add();
        y = 735;
      }
      page.drawText(s, { x: 45, y, font, size, color: strong ? violet : ink });
      y -= size * 1.48;
    }
    for (const s of value.split(/\r?\n/)) {
      let buffer = "";
      for (const word of s.split(/\s+/)) {
        if (buffer && font.widthOfTextAtSize(buffer + " " + word, size) > 500) {
          line(buffer);
          buffer = "";
        }
        if (buffer) buffer += " ";
        if (font.widthOfTextAtSize(word, size) > 500) {
          for (const ch of word) {
            if (font.widthOfTextAtSize(buffer + ch, size) > 500) {
              line(buffer);
              buffer = "";
            }
            buffer += ch;
          }
        } else buffer += word;
      }
      line(buffer);
    }
    y -= 6;
  }
  paragraph(item.status + "   /   Issued " + date(item.created), 11, true);
  paragraph(t.title, 23, true);
  paragraph(names.join("  /  "), 14);
  paragraph(t.scope);
  if (item.scope || t.proposal)
    paragraph("Proposal · " + (item.scope || t.proposal));
  paragraph(
    [
      t.mode,
      t.area,
      t.start && date(t.start),
      t.start && t.duration + " minutes",
      t.flexibility,
      t.eta,
    ]
      .filter(Boolean)
      .join("  /  "),
  );
  paragraph(
    "Delivery · " +
      (item.delivery || t.delivery) +
      "    Revisions · " +
      t.revisions,
  );
  if (t.exclusions) paragraph("Excluded · " + t.exclusions);
  if (item.expires) paragraph("Respond by " + date(item.expires));
  paragraph(
    "Service   " +
      money(item.cents || t.cents) +
      "     /     Basqo fee   USD 0.00",
  );
  paragraph("Total   " + money(item.cents || t.cents), 19, true);
  paragraph(
    "Direct settlement between parties. Basqo holds no funds. This document is not proof of payment.",
    10,
  );
  for (const [i, p] of pdf.getPages().entries()) {
    p.drawText("Open in Basqo   /   Sign-in required", {
      x: 45,
      y: 42,
      font: bold,
      size: 10,
      color: violet,
    });
    p.drawText(i + 1 + "  /  " + pdf.getPageCount(), {
      x: 490,
      y: 42,
      font: body,
      size: 10,
    });
    p.node.set(
      PDFName.of("Annots"),
      pdf.context.obj([
        pdf.context.register(
          pdf.context.obj({
            Type: "Annot",
            Subtype: "Link",
            Rect: [44, 35, 260, 60],
            Border: [0, 0, 0],
            A: { S: "URI", URI: PDFString.of(url) },
          }),
        ),
      ]),
    );
  }
  return Buffer.from(await pdf.save());
}
