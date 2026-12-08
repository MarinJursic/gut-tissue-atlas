import { gunzipSync } from "node:zlib";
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
  plugins: [
    {
      name: "marker-support-coordinates",
      setup(builder) {
        builder.onLoad(
          { filter: /marker-patches\.csv\.gz$/ },
          async ({ path }) => {
            const halo = {};
            const lines = gunzipSync(await readFile(path))
              .toString()
              .trimEnd()
              .split("\n")
              .slice(1);
            for (const line of lines) {
              const [donor, id, x, y, core] = line.split(",", 5);
              if (core === "0")
                (halo[donor] ??= []).push([Number(id), Number(x), Number(y)]);
            }
            return { contents: JSON.stringify(halo), loader: "json" };
          },
        );
      },
    },
  ],
  legalComments: "inline",
  target: "es2022",
});
const js = result.outputFiles.find((f) => f.path.endsWith(".js")).text;
const css = result.outputFiles.find((f) => f.path.endsWith(".css")).text;
const template = await readFile(
  new URL("../index.html", import.meta.url),
  "utf8",
);
const fontLicense = await readFile(
  new URL(
    "../node_modules/@fontsource-variable/dm-sans/LICENSE",
    import.meta.url,
  ),
  "utf8",
);
const html = template
  .replace("/* ATLAS_CSS */", () => css)
  .replace("/* ATLAS_JS */", () => js.replace(/<\/script/gi, "<\\/script"))
  .replace(
    "</html>",
    () =>
      `<!-- Embedded font licenses\n${fontLicense.replaceAll("--", "—")}\n-->\n</html>`,
  );
await mkdir(output, { recursive: true });
await writeFile(new URL("atlas.html", output), html);
console.log("Built outputs/atlas.html");
