import { createReadStream, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";

import { decodeLook } from "@table-tennis/game";

import type { Profiles } from "./profiles";

const types: Record<string, string> = {
  ".css": "text/css",
  ".glb": "model/gltf-binary",
  ".js": "text/javascript",
  ".mp3": "audio/mpeg",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
};

interface Asset {
  path: string;
  size: number;
  type: string;
}

// Only paths in the immutable Vite build can resolve to files. No directory
// lookups, URL decoding or synchronous filesystem work on the request path.
function staticFiles(root: string): Map<string, Asset> {
  const files = new Map<string, Asset>();
  const index = join(root, "index.html");
  const page = { path: index, size: statSync(index).size, type: "text/html; charset=utf-8" };
  for (const route of ["/", "/lab", "/lab/"])
    files.set(route, page);
  // These stable URLs share the page's authentication and freshness policy.
  for (const [name, type] of Object.entries({
    "app.webmanifest": "application/manifest+json",
    "icon.svg": "image/svg+xml",
    "icon-192.png": "image/png",
    "icon-512.png": "image/png",
  })) {
    const path = join(root, name);
    files.set("/" + name, { path, size: statSync(path).size, type });
  }
  for (const item of readdirSync(join(root, "assets"), { withFileTypes: true })) {
    const type = types[extname(item.name)];
    if (type && item.isFile()) {
      const route = "/assets/" + item.name;
      const path = join(root, route);
      files.set(route, { path, size: statSync(path).size, type });
    }
  }
  return files;
}

// Caddy verifies group membership. The user ID comes only from forward_auth.
// Reject missing or combined IDs even on the WebSocket upgrade.
export function identity(req: IncomingMessage, origin: URL): string | undefined {
  const user = req.headers["x-auth-user"];
  if (
    req.headers.host === origin.host &&
    typeof user === "string" &&
    /^[A-Za-z0-9._-]{1,128}$/.test(user)
  )
    return user;
}

async function readCharacter(req: IncomingMessage): Promise<string | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 512) {
      req.resume();
      return;
    }
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"))?.character;
    if (typeof value === "string" && decodeLook(value))
      return value;
  } catch {
    return;
  }
}

async function profile(
  req: IncomingMessage,
  res: ServerResponse,
  user: string,
  store: Profiles,
  origin: URL,
): Promise<void> {
  let character: string | undefined;
  if (req.method === "PUT") {
    if (req.headers.origin !== origin.origin) {
      res.writeHead(403).end();
      return;
    }
    if (req.headers["content-type"]?.split(";")[0] !== "application/json") {
      res.writeHead(415).end();
      return;
    }
    character = await readCharacter(req);
    if (!character) {
      res.writeHead(400).end();
      return;
    }
  }
  const result = await store.query({ user, character });
  if (!result) {
    res.writeHead(503).end();
    return;
  }
  res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
}

export function handler(root: string, origin: URL, store: Profiles): RequestListener {
  const files = staticFiles(root);
  return (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const route = req.url?.split("?", 1)[0] ?? "";
    if (
      route === "/healthz" &&
      req.method === "GET" &&
      req.headers.host === "127.0.0.1:" + req.socket.localPort
    ) {
      res.end("ok");
      return;
    }
    const user = identity(req, origin);
    if (!user) {
      res.writeHead(401).end();
      return;
    }
    if (
      route === "/api/me" && req.method === "GET" ||
      route === "/api/me/character" && req.method === "PUT"
    ) {
      void profile(req, res, user, store, origin).catch(() => res.writeHead(503).end());
      return;
    }
    serve(req, res, route, files.get(route));
  };
}

// Media elements request a single byte interval when starting or seeking.
// Ignore unsupported units and multipart ranges, serving the full resource.
function musicRange(value: string | undefined, size: number): { start: number; end: number }
  | null
  | undefined {
  const match = value?.match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || !match[1] && !match[2])
    return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

function serve(req: IncomingMessage, res: ServerResponse, route: string, file?: Asset): void {
  if (!file || req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(404).end();
    return;
  }
  if (route.startsWith("/assets/"))
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
  const music = file.type === "audio/mpeg";
  if (music)
    res.setHeader("Accept-Ranges", "bytes");
  const range = music && req.method === "GET" && !req.headers["if-range"]
    ? musicRange(req.headers.range, file.size)
    : undefined;
  if (range === null) {
    res.writeHead(416, { "Content-Range": "bytes */" + file.size }).end();
    return;
  }
  if (range)
    res.setHeader("Content-Range", "bytes " + range.start + "-" + range.end + "/" + file.size);
  res.writeHead(
    range ? 206 : 200,
    {
      "Content-Type": file.type,
      "Content-Length": range ? range.end - range.start + 1 : file.size,
    },
  );
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const stream = createReadStream(file.path, range);
  res.on("close", () => stream.destroy());
  stream.on("error", () => res.destroy()).pipe(res);
}
