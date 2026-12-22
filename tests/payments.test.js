import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Paynow } from "paynow";
import express from "express";
import { once } from "node:events";

test("Paynow checkout and server reconciliation with signed fixtures", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "bloom-pay-"));
  const sellerID = "a".repeat(24),
    buyerID = "b".repeat(24);
  process.env.DATA_DIR = directory;
  process.env.ORIGIN = "https://market.example";
  process.env.PAYNOW_MERCHANTS = JSON.stringify({
    [sellerID]: { id: "123", key: "fixture-key" },
  });
  const { Order, db } = await import("../server/models.js");
  const { payments, publicOrder } = await import("../server/payments.js");
  const order = Order.create({
    buyerID,
    sellerID,
    title: "Service",
    status: "Active",
    price: 75,
    paid: "Unrecorded",
    history: [],
  });
  const app = express(),
    api = express.Router(),
    notices = [];
  app.use("/api", api);
  api.use((req, res, next) => {
    req.me = { _id: buyerID, email: "test@example.org" };
    next();
  });
  payments(app, api, async (user) => notices.push(user));
  app.use((err, req, res, next) => res.sendStatus(err.status || 500));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  const request = fetch;
  const call = (path) => request(origin + path + order._id, { method: "POST" });
  const sdk = new Paynow("123", "fixture-key", "", "");
  let reference,
    amount = "75.00",
    status = "Sent",
    invalid = false;
  const pollurl =
    "https://www.paynow.co.zw/interface/checkpayment/?guid=fixture";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    let fields;
    if (url.pathname === "/interface/initiatetransaction") {
      const body = Object.fromEntries(options.body);
      assert.equal(body.amount, "75");
      assert.ok(sdk.verifyHash(body));
      reference = body.reference;
      fields = {
        status: "Ok",
        browserurl: "https://www.paynow.co.zw/checkout",
        pollurl,
      };
    } else {
      assert.equal(url.href, pollurl);
      fields = { reference, amount, paynowreference: "1234", pollurl, status };
    }
    fields.hash = invalid ? "invalid" : sdk.generateHash(fields, "fixture-key");
    return new Response(new URLSearchParams(fields));
  });
  assert.equal((await call("/api/checkout/")).status, 200);
  assert.equal((await call("/api/checkout/")).status, 409);
  const latest = () => Order.get(order._id);
  assert.equal(latest().paid, "Paynow pending");
  assert.equal(publicOrder(latest(), sellerID).resume, undefined);
  assert.equal(publicOrder(latest(), buyerID).gateway, undefined);
  status = "Paid";
  invalid = true;
  assert.equal((await call("/paynow/result/")).status, 502);
  invalid = false;
  amount = "1";
  assert.equal((await call("/api/payment/")).status, 502);
  assert.equal(latest().paid, "Paynow pending");
  amount = "75.00";
  assert.equal((await call("/api/payment/")).status, 200);
  assert.equal((await call("/paynow/result/")).status, 200);
  assert.equal(latest().paid, "Paynow confirmed");
  assert.equal(latest().history.length, 1);
  assert.deepEqual(notices, [buyerID, sellerID]);
  status = "Refunded";
  assert.equal((await call("/paynow/result/")).status, 200);
  assert.equal(latest().paid, "Paynow refunded");
});
