import { createReadStream, readdirSync, statSync } from "node:fs";
import paths from "node:path";
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";

import type { Profiles } from "./profiles";

const types: Record<string, string> = {
  ".css": "text/css",
  ".glb": "model/gltf-binary",
  ".js": "text/javascript",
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
  const index = paths.join(root, "index.html");
  const page = { path: index, size: statSync(index).size, type: "text/html; charset=utf-8" };
  for (const route of ["/", "/lab", "/lab/"])
    files.set(route, page);
  for (const item of readdirSync(paths.join(root, "assets"), { withFileTypes: true })) {
    const type = types[paths.extname(item.name)];
    if (type && item.isFile()) {
      const route = "/assets/" + item.name;
      const path = paths.join(root, route);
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
    if (typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,31}$/.test(value))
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

function serve(req: IncomingMessage, res: ServerResponse, route: string, file?: Asset): void {
  if (!file || req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(404).end();
    return;
  }
  if (route.startsWith("/assets/"))
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
  res.writeHead(200, { "Content-Type": file.type, "Content-Length": file.size });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const stream = createReadStream(file.path);
  res.on("close", () => stream.destroy());
  stream.on("error", () => res.destroy()).pipe(res);
}
