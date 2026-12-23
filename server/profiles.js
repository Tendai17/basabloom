import {
  check,
  str,
  number,
  categories,
  tags,
  requireRole,
  available,
  complete,
} from "./domain.js";
import { User, transaction } from "./models.js";

import { hasContact } from "./assist.js";
const roles = ["provider", "client"];
const common = [
  "given",
  "surname",
  "display",
  "city",
  "area",
  "mode",
  "description",
];
const fields = {
  provider: [
    ...common,
    "services",
    "title",
    "skills",
    "categories",
    "experience",
    "languages",
    "areas",
    "rate",
    "usual",
    "earliest",
    "frequency",
    "quick",
    "link",
  ],
  client: [
    ...common,
    "business",
    "company",
    "companyBio",
    "industry",
    "other",
    "location",
    "position",
    "website",
    "size",
    "communication",
    "phone",
    "interests",
    "notifications",
  ],
};
const oneOf = (value, choices) => {
  check(choices.includes(value), "Choose " + choices.join(" or "));
  return value;
};
const optionalUrl = (url) => {
  if (!url) return "";
  check(
    /^https:\/\/[^\s]+$/i.test(url) &&
      URL.canParse(url) &&
      new URL(url).hostname,
    "Enter a valid HTTPS link",
  );
  return str(url, 8, 250);
};
export function profile(role, input, finish) {
  const data = {};
  for (const k of fields[role]) {
    const v = input[k];
    if (v == null) continue;
    if (k === "categories") {
      check(
        Array.isArray(v) && v.every((x) => categories.includes(x)),
        "Choose categories",
      );
      data[k] = [...new Set(v)];
    } else if (k === "skills") data.skills = tags(v);
    else if (["business", "quick", "notifications"].includes(k))
      data[k] = v === true;
    else
      data[k] = str(
        v,
        0,
        ["description", "companyBio", "services"].includes(k) ? 900 : 250,
      );
  }
  if (!finish) return data;
  function required(keys, max = 100, min = 2) {
    for (const k of keys) {
      check(
        data[k]?.length >= min && data[k].length <= max,
        "Check " + k + " (" + min + "–" + max + " characters)",
      );
    }
  }
  required(["given", "surname", "display"], 50);
  required(["city", "area"], 60);
  required(["description"], 900, 15);
  check(
    !hasContact(
      [
        "display",
        "city",
        "area",
        "description",
        "services",
        "title",
        "skills",
        "areas",
        "usual",
        "company",
        "companyBio",
        "industry",
        "other",
        "location",
        "experience",
        "languages",
      ]
        .map((k) => data[k])
        .flat()
        .join(" "),
    ),
    "Remove private contacts or street addresses from public fields",
  );
  oneOf(data.mode, ["Remote", "On site", "Both"]);
  if (role === "provider") {
    required(["services"], 900);
    required(["title", "experience", "languages", "usual"]);
    check(
      data.skills?.length && data.categories?.length,
      "Select at least one category and one skill",
    );
    if (data.mode !== "Remote") required(["areas"], 250);
    if (data.rate) data.rate = number(data.rate);
    oneOf(data.frequency, ["Immediate", "Daily", "Off"]);
    data.link = optionalUrl(data.link);
    if (data.earliest) {
      check(Number.isFinite(Date.parse(data.earliest)), "Check earliest start");
      data.earliest = new Date(data.earliest).toISOString();
    }
  } else {
    required(["interests"], 250);
    oneOf(data.communication, ["Inbox", "Phone", "WhatsApp"]);
    if (data.communication !== "Inbox")
      check(/^\+?[0-9 ]{7,18}$/.test(data.phone), "Enter a valid phone number");
    else delete data.phone;
    if (data.business) {
      required(["company", "industry", "location", "position"]);
      required(["companyBio"], 900, 10);
      if (data.industry === "Other") required(["other"]);
      data.website = optionalUrl(data.website);
    } else
      for (const f of [
        "company",
        "companyBio",
        "industry",
        "location",
        "position",
        "website",
        "size",
        "other",
      ])
        delete data[f];
  }
  return data;
}
export function publicUser(u) {
  const {
    _id,
    username,
    image,
    verified,
    portfolio,
    city,
    area,
    description,
    categories,
    skills,
    remote,
  } = u;
  const p = u.roles?.provider,
    c = u.roles?.client;
  const result = {
    _id,
    username,
    image,
    verified,
    portfolio,
    city,
    area,
    description,
    categories,
    skills,
    available: available(u),
    remote,
  };
  if (p)
    for (const k of [
      "services",
      "title",
      "experience",
      "languages",
      "areas",
      "rate",
      "usual",
      "link",
      "mode",
    ])
      result[k] = p[k];
  if (c)
    result.client = {
      display: c.display,
      city: c.city,
      description: c.description,
      ...(c.business
        ? {
            company: c.company,
            companyBio: c.companyBio,
            website: c.website,
            industry: c.industry === "Other" ? c.other : c.industry,
            logo: c.image,
          }
        : {}),
    };
  return result;
}
export function registerProfiles(api, asset, refresh) {
  api.post("/onboarding/:role", async ({ me, body: b, params }, res) => {
    const role = oneOf(params.role, roles),
      finish = b.finish === true;
    const values = profile(role, b.values || {}, finish);
    const step = number(b.step, 0, 3);
    await transaction(async () => {
      const u = await User.get(me._id, true);
      u.drafts ??= {};
      u.roles ??= {};
      const oldImage =
        (u.drafts[role] || u.roles[role])?.image ??
        (role === "provider" ? u.image : "");
      const image = b.remove
        ? ""
        : b.photo
          ? await asset(u._id, b.photo)
          : oldImage;
      u.portal = role;
      if (!finish) u.drafts[role] = { ...values, image, step };
      else {
        u.roles[role] = { ...values, image, completed: true };
        delete u.drafts[role];
        if (role === "provider" || !complete(u, "provider")) {
          if (u.username !== values.display) {
            u.verified = false;
            u.verificationPending = false;
          }
          Object.assign(u, {
            username: values.display,
            city: values.city,
            area: values.area,
            description: values.description,
            image,
          });
        }
        if (role === "provider")
          Object.assign(u, {
            skills: values.skills,
            categories: values.categories,
            remote: values.mode !== "On site",
            available: false,
            until: null,
            alerts: values.quick,
          });
      }
      await User.save(u);
    });
    res.json({ role });
  });
  api.post("/portal", async ({ me, body }, res) => {
    me.portal = oneOf(body.role, roles);
    await User.save(me);
    res.json({});
  });
  api.post("/availability", async ({ me, body: b }, res) => {
    const on = b.available === true;
    if (on) {
      requireRole(me, "provider");
      const p = me.roles.provider;
      me.liveMode = oneOf(
        b.mode || p.mode,
        p.mode === "Both" ? ["Both", "Remote", "On site"] : [p.mode],
      );
      me.liveAreas = str(b.areas || p.areas || me.city, 2, 250);
      me.until = new Date(
        Date.now() + number(b.minutes ?? 60, 5, 480) * 60000,
      ).toISOString();
    }
    me.available = on;
    me.paused = b.pause === true && !on;
    if (!on && !me.paused) me.until = null;
    await User.save(me);
    if (on) await refresh(me);
    res.json({ until: me.until });
  });
  api.post("/preferences", async ({ me, body: b }, res) => {
    me.sound = b.sound === true;
    me.emailAlerts = !!(b.emailAlerts && me.emailConfirmed);
    const p = me.roles?.provider;
    if (p) {
      p.frequency = oneOf(b.frequency, ["Immediate", "Daily", "Off"]);
      p.quick = me.alerts = b.quick === true;
    }
    if (me.roles?.client)
      me.roles.client.notifications = b.notifications === true;
    await User.save(me);
    if (available(me)) await refresh(me);
    res.json({});
  });
}
