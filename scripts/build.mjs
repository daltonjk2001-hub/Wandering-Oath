import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
for (const file of ["index.html", "app.js", "styles.css", "sw.js", "manifest.webmanifest"]) {
  await cp(path.join(ROOT, "apps", "web", file), path.join(DIST, file));
}
await cp(path.join(ROOT, "apps", "web", "assets"), path.join(DIST, "assets"), { recursive: true });
for (const name of ["core", "content", "abilities", "persistence", "ai-director"]) {
  await mkdir(path.join(DIST, "packages", name), { recursive: true });
  await cp(path.join(ROOT, "packages", name, "src"), path.join(DIST, "packages", name, "src"), { recursive: true });
}
await writeFile(path.join(DIST, "build-info.json"), JSON.stringify({
  name: pkg.name,
  version: pkg.version,
  builtAt: new Date().toISOString(),
  entry: "/index.html",
  offlineFirst: true,
}, null, 2) + "\n");
process.stdout.write(`Built ${pkg.name}@${pkg.version} to dist/\n`);
