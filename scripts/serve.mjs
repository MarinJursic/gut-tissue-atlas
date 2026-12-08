import "./build.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const page = new URL("../outputs/atlas.html", import.meta.url);
const port = Number(process.env.PORT ?? 48327);
createServer(async (req, res) => {
  if (
    !["/", "/atlas.html"].includes(
      new URL(req.url, "http://localhost").pathname,
    )
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(await readFile(page));
}).listen(port, "127.0.0.1", () =>
  console.log(`Tissue Neighborhood Atlas at http://127.0.0.1:${port}/`),
);
