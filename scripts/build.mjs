import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const output = new URL("../outputs/", import.meta.url);
const result = await build({
  entryPoints: ["src/main.js"],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  outdir: "out",
  loader: { ".woff2": "dataurl", ".bin": "binary" },
  legalComments: "inline",
  target: "es2022",
});
const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;
const css = result.outputFiles.find((f) => f.path.endsWith(".css")).text;
const template = await readFile(
  new URL("../index.html", import.meta.url),
  "utf8",
);
const licenses = await Promise.all(
  ["@fontsource/instrument-serif", "@fontsource-variable/dm-sans"].map(
    async (pkg) =>
      readFile(
        new URL("../node_modules/" + pkg + "/LICENSE", import.meta.url),
        "utf8",
      ),
  ),
);
const html = template
  .replace("/* ATLAS_CSS */", () => css)
  .replace("/* ATLAS_JS */", () => js.replace(/<\/script/gi, "<\\/script"))
  .replace(
    "</html>",
    () =>
      `<!-- Embedded font licenses\n${licenses.join("\n\n").replaceAll("--", "—")}\n-->\n</html>`,
  );
await mkdir(output, { recursive: true });
await writeFile(new URL("atlas.html", output), html);
console.log("Built outputs/atlas.html");
