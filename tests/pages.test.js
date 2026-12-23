import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { routes } from "../client/routes.js";
import { PDFDocument, PDFName } from "pdf-lib";
import express from "express";
import { resolve } from "node:path";

test(
  "GitHub Pages supports offline PDF export, service packages and cross-device quote replies",
  { skip: !process.env.BROWSER_TEST },
  async (t) => {
    const { chromium } = await import("@playwright/test");
    const app = express();
    app.use("/basabloom/site", express.static(resolve("site")));
    for (const key of Object.keys(routes)) {
      const dir = key ? key + "/" : "";
      app.get("/basabloom/" + dir, (req, res) =>
        res.sendFile(resolve(dir + "index.html")),
      );
    }
    app.get("/basabloom/sw.js", (req, res) => res.sendFile(resolve("sw.js")));
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const home = "http://127.0.0.1:" + server.address().port + "/basabloom/";
    const browser = await chromium.launch({
      executablePath: process.env.BROWSER_PATH || undefined,
    });
    t.after(() => browser.close());
    for (const width of [390, 1380]) {
      const p = await browser.newPage({ viewport: { width, height: 880 } });
      p.setDefaultTimeout(8000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      await p.goto(home);
      await p.locator(".hero").waitFor();
      await p.waitForFunction(() => !!navigator.serviceWorker.controller);
      await p.evaluate(() => document.fonts.ready);
      if (process.env.CAPTURE_PAGES)
        await p.screenshot({
          path: "/tmp/bloom-home-" + width + ".png",
          fullPage: true,
        });
      assert.equal(await p.evaluate(() => document.body.scrollWidth), width);
      const manifest = await p.evaluate(async () =>
        (await fetch(document.querySelector("link[rel=manifest]").href)).json(),
      );
      assert.equal(manifest.scope, "/basabloom/");
      assert.equal(manifest.start_url, "/basabloom/");
      await p.context().setOffline(true);
      await p.reload();
      await p.getByLabel("Search services").fill("website");
      await p.locator(".search button").click();
      await p.getByLabel("Save Business website").click();
      await p.getByText("Business website", { exact: true }).first().click();
      assert.equal(await p.locator("select").inputValue(), "Business website");
      await p
        .getByLabel("Project details")
        .fill(
          width === 390
            ? "Design a mobile-friendly website for a Harare craft shop. Include a product catalogue, trading hours, directions and an enquiry form. Provide training so our staff can update prices and stock."
            : "Create a website for a shop. ".repeat(100) + "End of brief.",
        );
      await p.getByLabel("Project name").fill("Harare craft shop website");
      await p.getByLabel("Budget (USD)").fill("450");
      await p
        .getByLabel("Target date")
        .fill(new Date().getFullYear() + 1 + "-05-01");
      await p.getByLabel("Location").fill("Harare");
      if (process.env.CAPTURE_PAGES)
        await p.screenshot({
          path: "/tmp/brief-" + width + ".png",
          fullPage: true,
        });
      const downloaded = p.waitForEvent("download");
      await p.getByText("Download project brief PDF").click();
      const file = await downloaded;
      assert.equal(file.suggestedFilename(), "BasaBloom-brief.pdf");
      if (process.env.CAPTURE_PAGES)
        await file.saveAs("/tmp/test-" + width + ".pdf");
      const pdf = await PDFDocument.load(readFileSync(await file.path()));
      assert.equal(
        pdf.getTitle(),
        "BasaBloom • Project brief • Business website",
      );
      assert.equal(width === 390, pdf.getPageCount() === 1);
      await save(p);
      const link = await shared(p);
      const annotation = pdf.getPages().at(-1).node.Annots().lookup(0);
      const pdfLink = annotation
        .lookup(PDFName.of("A"))
        .lookup(PDFName.of("URI"))
        .decodeText();
      assert.equal(pdfLink, link);
      const local = p.url();
      const provider = await browser.newPage({
        viewport: { width, height: 880 },
      });
      provider.setDefaultTimeout(8000);
      provider.on("pageerror", (e) => errors.push(e.message));
      await provider.goto(pdfLink);
      await provider.getByText("Reply with quote").click();
      await provider
        .getByLabel("Provider or business name")
        .fill("Design Team");
      await provider
        .getByLabel("Scope of work")
        .fill("Storefront, contact form and training");
      await provider.getByLabel("Price (USD)").fill("400");
      await provider.getByLabel("Days").fill("12");
      await save(provider);
      await p.goto(await shared(provider));
      await p.getByText("Save to workspace").click();
      await p.getByText("Saved on this device").waitFor();
      await p.goto(local);
      await p.getByText("US$50 under budget").waitFor();
      await p.getByText("Review quote").click();
      await p.getByText("Select quote").click();
      await p.getByText(/Confirm this selection/).waitFor();
      await provider.goto(await shared(p));
      await provider.getByText(/Confirm this selection/).waitFor();
      await provider.goto(home + "sell/");
      await provider.getByLabel("Provider or business name").fill("Studio");
      await provider.getByLabel("What you offer").fill("Design for your brand");
      await provider.getByText("Add package").click();
      for (const i of [0, 1]) {
        await provider
          .getByLabel("Package name")
          .nth(i)
          .fill("Option " + i);
        await provider
          .getByLabel("Included work")
          .nth(i)
          .fill("Logo in SVG and PNG");
        await provider
          .getByLabel("Price (USD)")
          .nth(i)
          .fill(String(50 + i * 20));
        await provider.getByLabel("Days").nth(i).fill("5");
      }
      await provider.getByLabel("Location").fill("Remote");
      await save(provider);
      await p.goto(await shared(provider));
      await p.getByText("Request this package").nth(1).click();
      assert.equal(await p.getByLabel("Budget (USD)").inputValue(), "70");
      assert.equal(await p.getByLabel("Location").inputValue(), "Remote");
      await p.goto(home + "workspace/");
      await p.getByLabel("Document type").selectOption("brief");
      await p.getByLabel("Status").selectOption("Completed");
      await p.reload();
      await p.getByLabel("Document type").selectOption("brief");
      assert.equal(await p.getByLabel("Status").inputValue(), "Completed");
      await p.getByText("Saved skills").click();
      await p.getByText("Business website", { exact: true }).waitFor();
      await p.goto(home + "view/#v1.abc!");
      await p.getByText("Document unavailable").waitFor();
      for (const route of Object.keys(routes).filter(Boolean)) {
        await p.goto(home + route + "/");
        await p.locator("h1").waitFor();
        assert.equal(
          await p.evaluate(() => document.body.scrollWidth),
          width,
          route,
        );
      }
      assert.deepEqual(errors, []);
      await provider.close();
      await p.close();
    }
  },
);
async function save(p) {
  await p.getByRole("button", { name: "Save & review" }).click();
  await p.getByText("Saved on this device").waitFor();
}
async function shared(p) {
  await p.getByText("Show link").click();
  return p.getByLabel("Document link").inputValue();
}
