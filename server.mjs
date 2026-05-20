import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const root = process.cwd();
await loadLocalEnv();
const port = Number(process.env.PORT || 4173);

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp"
};

async function loadLocalEnv() {
  try {
    const contents = await readFile(join(root, ".env"), "utf8");
    for (const rawLine of contents.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;

      const separator = line.indexOf("=");
      if (separator === -1) continue;

      const key = line.slice(0, separator).trim();
      const value = cleanEnvValue(line.slice(separator + 1));
      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  } catch {
    // Local .env is optional; Cloudflare Pages supplies variables itself.
  }
}

function cleanEnvValue(value) {
  const trimmed = value.trim();
  const quote = trimmed[0];
  if ((quote === "\"" || quote === "'") && trimmed.endsWith(quote)) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function resolvePath(url) {
  const pathname = decodeURIComponent(new URL(url, "http://localhost").pathname);
  const cleanPath = pathname === "/" ? "/index.html" : pathname;
  const fullPath = normalize(join(root, cleanPath));

  if (!fullPath.startsWith(root)) {
    return join(root, "index.html");
  }

  return fullPath;
}

createServer(async (req, res) => {
  try {
    if ((req.url || "").startsWith("/api/config")) {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({
        manifestUrl: process.env.BUILD_MANIFEST_URL || "/build.json",
        supportEmail: process.env.SUPPORT_EMAIL || "gk991789@gmail.com",
        founder: process.env.FOUNDER_NAME || "Gavnish Kumar",
        contactEnabled: Boolean(process.env.RESEND_API_KEY)
      }));
      return;
    }

    if ((req.url || "").startsWith("/api/contact")) {
      res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({
        error: "Hosted email is not configured in this local preview.",
        fallback: true,
        supportEmail: process.env.SUPPORT_EMAIL || "gk991789@gmail.com"
      }));
      return;
    }

    const filePath = resolvePath(req.url || "/");
    const body = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": types[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(body);
  } catch {
    const fallback = await readFile(join(root, "index.html"));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(fallback);
  }
}).listen(port, () => {
  console.log(`App Release Manager running at http://localhost:${port}`);
});
