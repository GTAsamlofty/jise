// Copies the web app into desktop/dist, which is what the Mac app shows.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url)), root = here + "../", dist = here + "dist/";
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
for (const f of ["app.css", "app.js", "icons"]) cpSync(root + f, dist + f, { recursive: true });
// The page's security policy must also let it talk to the app around it, and ask GitHub for the latest version.
const from = "connect-src 'self'";
const html = readFileSync(root + "index.html", "utf8");
if (html.split(from).length !== 2) throw new Error("connect-src not found once in index.html");
writeFileSync(dist + "index.html", html.replace(from, from + " ipc: http://ipc.localhost https://api.github.com").replace('<link rel="manifest" href="manifest.webmanifest">\n', ""));
