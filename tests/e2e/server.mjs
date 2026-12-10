// Static server for the browser smoke tests (no dependencies).
//
// Serves the site the way GitHub Pages does: under /jochi-portfolio/, only the
// files deploy.yml publishes (index.html, 404.html, the Search Console file and assets/), and 404.html
// with status 404 for anything else, at any depth. /jochi-portfolio redirects
// to /jochi-portfolio/, like Pages.
//
//   node tests/e2e/server.mjs        # http://127.0.0.1:8828/jochi-portfolio/
//   E2E_PORT=9000 node tests/e2e/server.mjs
//
// It only listens on 127.0.0.1, the address playwright.config.mjs expects.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const BASE = "/jochi-portfolio/";
// Google Search Console ownership file, published as is by deploy.yml.
const SEARCH_CONSOLE_FILE = "google61820f80819df595.html";
const PORT = Number(process.env.E2E_PORT) || 8828;
const HOST = "127.0.0.1";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".xml": "application/xml",
  ".webmanifest": "application/manifest+json",
  ".pdf": "application/pdf",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".zip": "application/zip",
};

// Same set of files as the Pages artifact in deploy.yml.
function isPublished(rel) {
  return rel === "index.html" || rel === "404.html" || rel === SEARCH_CONSOLE_FILE || rel.startsWith("assets/");
}

async function fileFor(pathname) {
  if (!pathname.startsWith(BASE)) return null;
  let rel;
  try {
    rel = decodeURIComponent(pathname.slice(BASE.length));
  } catch {
    return null;
  }
  if (rel === "") rel = "index.html";
  // A file path with a trailing slash is a 404 on Pages.
  if (rel.endsWith("/")) return null;
  const file = resolve(ROOT, rel);
  if (
    !file.startsWith(ROOT + sep) ||
    !isPublished(
      file
        .slice(ROOT.length + 1)
        .split(sep)
        .join("/")
    )
  )
    return null;
  try {
    return (await stat(file)).isFile() ? file : null;
  } catch {
    return null;
  }
}

function send(req, res, status, type, body) {
  res.writeHead(status, { "Content-Type": type, "Content-Length": body.length, "Cache-Control": "no-store" });
  res.end(req.method === "HEAD" ? undefined : body);
}

const server = createServer(async (req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const { pathname, search } = new URL(req.url, "http://localhost");
  if (pathname === BASE.slice(0, -1)) {
    res.writeHead(301, { Location: BASE + search }).end();
    return;
  }
  try {
    const file = await fileFor(pathname);
    if (file) {
      send(req, res, 200, TYPES[extname(file)] || "application/octet-stream", await readFile(file));
    } else {
      send(req, res, 404, TYPES[".html"], await readFile(join(ROOT, "404.html")));
    }
  } catch (err) {
    // A failed read answers 500 (and fails that test) instead of stopping the server.
    console.error(err);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Serving ${ROOT} at http://${HOST}:${PORT}${BASE}`);
});
