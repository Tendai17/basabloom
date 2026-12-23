import { routes } from "../client/routes.js";
import { build } from "vite";
import { createHash } from "node:crypto";
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  unlinkSync,
} from "node:fs";
import { resolve } from "node:path";

// The repository root is the GitHub Pages publishing source. Keep the Node
// application and its normal client/dist build independent of this build.
const base = "/basabloom/";
const out = resolve("site");
const live = process.env.MARKETPLACE_URL || "";
if (live) {
  const u = new URL(live);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== "/"
  )
    throw Error("Use the HTTPS marketplace origin");
}
await build({
  define: { __LIVE_URL__: JSON.stringify(live) },
  root: "client",
  base: base + "site/",
  envDir: false,
  plugins: [
    {
      name: "public-homepage",
      transformIndexHtml: {
        order: "pre",
        handler: (html) => html.replace("/App.jsx", "/Pages.jsx"),
      },
    },
  ],
  build: { outDir: out, emptyOutDir: true },
});
const template = readFileSync("site/index.html", "utf8");
unlinkSync("site/index.html");
copyFileSync("client/fonts/OFL.txt", "site/OFL.txt");
const pages = Object.keys(routes).map((route) => {
  const dir = route ? route + "/" : "./";
  if (route) mkdirSync(dir, { recursive: true });
  const [title, description] = routes[route];
  writeFileSync(
    dir + "index.html",
    template.replace(
      /<title>.*<\/title>/,
      '<meta name="referrer" content="no-referrer" />\n    <meta name="description" content="' +
        description +
        '" />\n    <title>BasaBloom — ' +
        title +
        "</title>",
    ),
  );
  return dir;
});
unlinkSync("site/sw.js");
const manifest = JSON.parse(
  readFileSync("client/public/manifest.webmanifest", "utf8"),
);
manifest.id = manifest.scope = manifest.start_url = base;
manifest.icons.forEach((icon) => (icon.src = "." + icon.src));
manifest.shortcuts = ["services", "brief", "sell", "workspace"].map(
  (route) => ({
    name: routes[route][0],
    url: base + route + "/",
    icons: [manifest.icons[0]],
  }),
);
manifest.description =
  "Plan projects, create service cards, compare quotes and download PDFs offline.";
writeFileSync(
  "site/manifest.webmanifest",
  JSON.stringify(manifest, null, 2) + "\n",
);
const files = readdirSync("site", { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => f.parentPath + "/" + f.name)
  .sort();
const worker = readFileSync("client/pages-worker.js", "utf8");
const hash = createHash("sha256").update(worker);
for (const path of [...pages.map((dir) => dir + "index.html"), ...files])
  hash.update(readFileSync(path));
writeFileSync(
  "sw.js",
  worker
    .replace("CACHE_VERSION", hash.digest("hex").slice(0, 16))
    .replace("PRECACHE_FILES", JSON.stringify([...pages, ...files])),
);
