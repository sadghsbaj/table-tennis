// Exercise the shipped bundles and a real SQLite file with synthetic SSO
// headers on a random loopback port. Run after pnpm build.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { request } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

const { WebSocket } = createRequire(new URL("../apps/server/package.json", import.meta.url))("ws");
const host = "game.example.test";
const origin = "https://" + host;
const player = { "X-Auth-User": "player-one" };

async function start(dir) {
  const child = fork(
    "apps/server/dist/server.cjs",
    [],
    {
      env: { PORT: "0", APP_ORIGIN: origin, DATA_DIR: dir, WEB_ROOT: "apps/web/dist" },
    },
  );
  const exited = once(child, "exit");
  const [port] = await Promise.race([
    once(child, "message"),
    exited.then(() => {
      throw new Error("Server failed to start");
    }),
  ]);
  return {
    port,
    async stop() {
      child.kill();
      assert.deepEqual(await exited, [0, null]);
    },
  };
}

function call(port, path, headers = player, body) {
  return new Promise((resolve, reject) => {
    const method = body === undefined ? "GET" : "PUT";
    const req = request(
      {
        host: "127.0.0.1",
        port,
        path,
        method,
        headers: { Host: host, "Content-Type": "application/json", ...headers },
      },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          text += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text }));
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

function connect(port, headers, from = origin, side = "home") {
  return new WebSocket(
    "ws://127.0.0.1:" + port + "/lab/socket?room=0123456789abcdef01234567&side=" + side,
    { origin: from, headers: { Host: host, ...headers } },
  );
}

async function probeSockets(port) {
  await assert.rejects(once(connect(port, {}), "open"), /401/);
  await assert.rejects(once(connect(port, player, "https://other.example.test"), "open"), /401/);
  const a = connect(port, player);
  const b = connect(port, player, origin, "away");
  const replies = [a, b].map(
    (socket) =>
      new Promise((resolve, reject) => {
        socket.on("error", reject);
        socket.on("open", () => socket.send(JSON.stringify({ type: "ready", active: true })));
        socket.on("message", (data) => {
          const msg = JSON.parse(data);
          if (msg.type === "state" && msg.playing) {
            socket.send(
              JSON.stringify({
                type: "input",
                epoch: msg.epoch,
                tick: 1,
                samples: [[0, 0, 0, 0, 1], [0, 0, 0, 0, 1]],
              }),
            );
          }
          if (msg.type === "frame" && msg.tick === 2)
            resolve(msg.check);
        });
      }),
  );
  try {
    const [left, right] = await Promise.all(replies);
    assert.ok(left !== undefined && left === right);
  } finally {
    a.close();
    b.close();
  }
}

test(
  "production HTTP, authenticated WebSockets and durable profiles",
  { timeout: 12000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "tabletennis-test-"));
    let server = await start(dir);
    t.after(async () => {
      await server.stop();
      await rm(dir, { recursive: true });
    });
    const { port } = server;
    assert.equal((await call(port, "/healthz", { Host: "127.0.0.1:" + port })).text, "ok");
    for (const path of ["/", "/lab", "/api/me"])
      assert.equal((await call(port, path, {})).status, 401);
    assert.equal((await call(port, "/api/me", { "X-Auth-User": ["a", "b"] })).status, 401);
    assert.equal((await call(port, "/", { ...player, Host: "other.example.test" })).status, 401);
    for (const path of [
      "/server.cjs",
      "/assets/../server.cjs",
      "/data/tabletennis.sqlite",
      "/api/missing",
    ])
      assert.equal((await call(port, path)).status, 404);
    const page = await call(port, "/lab?net=solo");
    assert.equal(page.status, 200);
    assert.equal(page.text, (await call(port, "/")).text);
    const asset = page.text.match(/src="(\/assets\/[^"]+\.js)"/)[1];
    assert.equal((await call(port, asset, {})).status, 401);
    assert.match((await call(port, asset)).headers["cache-control"], /immutable/);
    const path = "/api/me/character";
    const body = JSON.stringify({ character: "test-player" });
    const auth = { ...player, Origin: origin };
    assert.equal((await call(port, path, player, body)).status, 403);
    assert.equal((await call(port, path, auth, "{}")).status, 400);
    assert.equal((await call(port, path, auth, "x".repeat(513))).status, 400);
    assert.equal((await call(port, path, auth, body)).text, body);
    assert.equal(
      (await call(port, "/api/me", { "X-Auth-User": "player-two" })).text,
      '{"character":null}',
    );

    const db = new DatabaseSync(join(dir, "tabletennis.sqlite"));
    assert.equal(db.prepare("PRAGMA journal_mode").get().journal_mode, "wal");
    db.exec("BEGIN IMMEDIATE");
    const blocked = call(port, path, auth, '{"character":"locked"}');
    try {
      // Both players must advance while the write is still waiting on disk.
      assert.equal(
        await Promise.race([probeSockets(port).then(() => "frame"), blocked.then(() => "write")]),
        "frame",
      );
      assert.equal((await blocked).status, 503);
    } finally {
      db.close();
    }
    await server.stop();
    server = await start(dir);
    assert.equal((await call(server.port, "/api/me")).text, body);
  },
);
