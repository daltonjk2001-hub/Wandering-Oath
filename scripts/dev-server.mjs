import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDirectorApiHandler } from "./director-api.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const USE_DIST = process.argv.includes("--dist");
const PUBLIC_ROOT = USE_DIST ? path.join(ROOT, "dist") : ROOT;
const WEB = USE_DIST ? PUBLIC_ROOT : path.join(ROOT, "apps", "web");
const PORT = Number(process.env.PORT ?? 4173);
const HOST = process.env.HOST ?? (process.argv.includes("--host") ? "0.0.0.0" : "127.0.0.1");
const directorApi = createDirectorApiHandler();
const MIME = {
  ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8",
  ".mjs":"text/javascript; charset=utf-8", ".json":"application/json; charset=utf-8", ".webmanifest":"application/manifest+json; charset=utf-8",
  ".svg":"image/svg+xml", ".md":"text/markdown; charset=utf-8", ".csv":"text/csv; charset=utf-8",
};

function resolveRequest(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return null; }
  if (decoded.includes("\0") || decoded.split("/").includes("..")) return null;
  if (decoded === "/") return path.join(WEB, "index.html");
  if (decoded.startsWith("/packages/")) return path.join(PUBLIC_ROOT, decoded.slice(1));
  if (!USE_DIST && decoded.startsWith("/docs/")) return path.join(ROOT, decoded.slice(1));
  if (!USE_DIST && decoded.startsWith("/apps/")) return path.join(ROOT, decoded.slice(1));
  return path.join(WEB, decoded.slice(1));
}

const server = http.createServer(async (req, res) => {
  if (!req.url) { res.writeHead(400).end("Bad request"); return; }
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  if (await directorApi(req, res, url)) return;
  const target = resolveRequest(url.pathname);
  if (!target || !target.startsWith(ROOT + path.sep)) { res.writeHead(403).end("Forbidden"); return; }
  try {
    const info = await stat(target);
    if (!info.isFile()) { res.writeHead(404).end("Not found"); return; }
    const body = await readFile(target);
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(target)] ?? "application/octet-stream",
      "Content-Length": body.length,
      "Cache-Control": path.extname(target) === ".html" ? "no-cache" : "public, max-age=300",
      "X-Content-Type-Options":"nosniff",
      "Referrer-Policy":"no-referrer",
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type":"text/plain; charset=utf-8" }).end("Not found");
  }
});
server.listen(PORT, HOST, () => {
  process.stdout.write(`AI Dungeon Master RPG running at http://${HOST}:${PORT}\n`);
  process.stdout.write(`${USE_DIST ? "Built preview" : "Source dev"} server. IndexedDB saves are stored by your browser origin.\n`);
});
