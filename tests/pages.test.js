import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import express from "express";
import { resolve } from "node:path";

test(
  "GitHub Pages homepage loads under /basabloom/ and works offline",
  { skip: !process.env.BROWSER_TEST },
  async (t) => {
    const { chromium } = await import("@playwright/test");
    const app = express();
    app.use("/basabloom/site", express.static(resolve("site")));
    app.get("/basabloom/", (req, res) => res.sendFile(resolve("index.html")));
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
      await p.getByText("Business website", { exact: true }).first().click();
      assert.equal(await p.locator("select").inputValue(), "Business website");
      await p.getByLabel("Project details").fill("Build a website for a shop");
      await p.getByLabel("Budget (USD)").fill("450");
      await p.getByLabel("Target date").fill("2099-05-01");
      await p.getByLabel("Location").fill("Harare");
      const downloaded = p.waitForEvent("download");
      await p.getByText("Download brief", { exact: true }).click();
      assert.match(
        readFileSync(await (await downloaded).path(), "utf8"),
        /Business website[\s\S]*US\$450[\s\S]*Harare/,
      );
      assert.deepEqual(errors, []);
      await p.close();
    }
  },
);
