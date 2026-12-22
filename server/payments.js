import { Paynow } from "paynow";
import { rateLimit } from "express-rate-limit";
import { Order, newId } from "./models.js";
import { check } from "./domain.js";

const origin = process.env.ORIGIN;
const merchants = JSON.parse(process.env.PAYNOW_MERCHANTS || "{}");
for (const [provider, config] of Object.entries(merchants)) {
  if (
    !/^https:\/\//.test(origin) ||
    !/^[a-f0-9]{24}$/.test(provider) ||
    !/^\d+$/.test(config.id) ||
    !config.key
  )
    throw Error(
      "Paynow requires an HTTPS origin and provider-specific USD credentials",
    );
}
function gateway(order) {
  const config = merchants[order.sellerID];
  check(config, "Paynow unavailable for this provider", 503);
  return new Paynow(
    String(config.id),
    config.key,
    origin + "/paynow/result/" + order._id,
    origin + "/order/" + order._id,
  );
}
export function publicOrder({ gateway, receipt, ...order }, id) {
  return {
    ...order,
    paynow: !!merchants[order.sellerID],
    paymentReference: gateway?.transaction,
    resume:
      id === order.buyerID && order.paid === "Paynow pending"
        ? gateway?.checkout
        : undefined,
  };
}
async function post(url, body) {
  try {
    const u = new URL(url);
    if (
      !["https://www.paynow.co.zw", "https://paynow.co.zw"].includes(u.origin)
    )
      throw Error();
    const r = await fetch(u, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    if (r.ok) return await r.text();
  } catch {}
  check(false, "Paynow is unavailable. Check your order before retrying.", 502);
}
export function paymentState(status, previous) {
  switch (status.toLowerCase()) {
    case "paid":
    case "delivered":
    case "awaiting delivery":
      return "Paynow confirmed";
    case "cancelled":
    case "failed":
      return previous === "Paynow pending" ? "Unrecorded" : previous;
    case "refunded":
      return "Paynow refunded";
    case "disputed":
      return "Paynow disputed";
    default:
      return previous;
  }
}

export function payments(app, api, notify) {
  const limit = rateLimit({ windowMs: 60000, limit: 30 });
  const busy = new Set();
  api.post("/checkout/:id", limit, async ({ params, me }, res) => {
    const o = await Order.get(params.id);
    check(o?.buyerID === me._id, "Only the client can check out", 403);
    check(
      ["Active", "Revision", "Delivered", "Completed"].includes(o.status) &&
        o.paid === "Unrecorded" &&
        !busy.has(o._id),
      "Checkout unavailable",
      409,
    );
    const client = gateway(o),
      reference = newId();
    busy.add(o._id);
    try {
      const payment = client.createPayment(reference, me.email);
      payment.add("BasaBloom order " + o._id + " ", o.price);
      const raw = await post(
        "https://www.paynow.co.zw/interface/initiatetransaction",
        new URLSearchParams(client.build(payment)),
      );
      let result;
      try {
        result = client.parse(raw);
      } catch {}
      check(
        result?.success &&
          [result.redirectUrl, result.pollUrl].every((url) =>
            /^https:\/\/(www\.)?paynow\.co\.zw\//i.test(url),
          ),
        "Could not validate Paynow checkout",
        502,
      );
      const latest = await Order.get(o._id);
      check(
        latest.paid === "Unrecorded" && latest.status === o.status,
        "Order changed. Please refresh.",
        409,
      );
      latest.paid = "Paynow pending";
      latest.gateway = {
        reference,
        checkout: result.redirectUrl,
        poll: result.pollUrl,
      };
      await Order.save(latest);
      res.json({ checkout: result.redirectUrl });
    } finally {
      busy.delete(o._id);
    }
  });
  // Notifications only trigger a fresh signed inquiry at the stored Paynow URL.
  async function refresh(id) {
    const o = await Order.get(id);
    check(o?.gateway, "Checkout unavailable", 404);
    const client = gateway(o);
    const raw = await post(o.gateway.poll);
    let result;
    try {
      result = client.parseStatusUpdate(raw);
    } catch {}
    check(
      result?.reference === o.gateway.reference &&
        Number(result.amount) === o.price &&
        result.paynowReference,
      "Could not verify payment",
      502,
    );
    const latest = await Order.get(id);
    if (
      latest.gateway?.reference !== o.gateway.reference ||
      latest.paid !== o.paid ||
      latest.paid === "Paynow refunded"
    )
      return;
    const paid = paymentState(result.status, latest.paid);
    if (paid === latest.paid) return;
    latest.paid = paid;
    latest.gateway.transaction = result.paynowReference;
    if (paid === "Unrecorded") delete latest.gateway;
    const action = paid === "Unrecorded" ? "Paynow checkout cancelled" : paid;
    latest.history.push({ _id: newId(), by: "Paynow", action, at: new Date() });
    await Order.save(latest);
    for (const user of [latest.buyerID, latest.sellerID])
      await notify(user, action + " • " + latest.title, "/order/" + id);
  }
  api.post("/payment/:id", limit, async ({ me, params }, res) => {
    const o = await Order.get(params.id);
    check(
      o && [o.buyerID, o.sellerID].includes(me._id),
      "Order unavailable",
      404,
    );
    await refresh(o._id);
    res.json({});
  });
  app.post(
    "/paynow/result/:id",
    rateLimit({ windowMs: 60000, limit: 120 }),
    async (req, res) => {
      await refresh(req.params.id);
      res.sendStatus(200);
    },
  );
}
