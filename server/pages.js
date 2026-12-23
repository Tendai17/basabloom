import { build } from "vite";
import { createHash } from "node:crypto";
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import { resolve } from "node:path";

// The repository root is the GitHub Pages publishing source. Keep the Node
// application and its normal client/dist build independent of this build.
const base = "/basabloom/";
const out = resolve("site");
await build({
  root: "client",
  base: base + "site/",
  envDir: false,
  plugins: [
    {
      name: "public-homepage",
      transformIndexHtml: {
        order: "pre",
        handler: (html) =>
          html
            .replace("/App.jsx", "/Pages.jsx")
            .replace(
              "<title>",
              '<meta name="description" content="Explore services in Zimbabwe and plan a freelance project."><title>',
            ),
      },
    },
  ],
  build: { outDir: out, emptyOutDir: true },
});
renameSync("site/index.html", "index.html");
unlinkSync("site/sw.js");
const manifest = JSON.parse(
  readFileSync("client/public/manifest.webmanifest", "utf8"),
);
manifest.id = manifest.scope = manifest.start_url = base;
manifest.icons.forEach((icon) => (icon.src = "." + icon.src));
manifest.shortcuts = [
  { name: "Explore services", url: base + "#services" },
  { name: "Plan a project", url: base + "#plan" },
];
manifest.description =
  "Explore services across Zimbabwe and create a project brief, even offline.";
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
for (const path of ["index.html", ...files]) hash.update(readFileSync(path));
writeFileSync(
  "sw.js",
  worker
    .replace("CACHE_VERSION", hash.digest("hex").slice(0, 16))
    .replace("PRECACHE_FILES", JSON.stringify(["./", ...files])),
);
