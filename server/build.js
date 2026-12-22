import { build } from "vite";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
await build({
  root: "client",
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
});
const path = "client/dist/sw.js";
writeFileSync(
  path,
  readFileSync(path, "utf8")
    .replace("BUILD_ID", Date.now().toString())
    .replace(
      "BUILD_ASSETS",
      JSON.stringify(
        readdirSync("client/dist/assets").map((name) => "/assets/" + name),
      ),
    ),
);
