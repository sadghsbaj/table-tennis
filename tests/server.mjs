// Exercise the shipped bundles and a real SQLite file with synthetic SSO
// headers on a random loopback port. Run after pnpm build.
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { on, once } from "node:events";
import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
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

async function probeDesktopApp(port, html) {
  const manifest = await call(port, "/app.webmanifest");
  assert.equal(manifest.status, 200);
  assert.equal(manifest.headers["content-type"], "application/manifest+json");
  assert.match(manifest.headers["cache-control"], /no-store/);
  const link = html.match(/<link[^>]+rel="manifest"[^>]*>/)[0];
  assert.match(link, /href="\/app\.webmanifest"/);
  assert.match(link, /crossorigin="use-credentials"/);
  const app = JSON.parse(manifest.text);
  assert.equal(app.display, "standalone");
  assert.equal(app.id, "/");
  assert.equal(app.start_url, "/");
  assert.equal(app.scope, "/");
  assert.ok(app.name);
  assert.deepEqual(app.icons.map((icon) => icon.sizes).sort(), ["192x192", "512x512"]);
  const favicon = await call(port, "/icon.svg");
  assert.equal(favicon.headers["content-type"], "image/svg+xml");
  assert.match(favicon.text, /viewBox="0 0 64 64"/);
  for (const icon of app.icons) {
    const response = await call(port, icon.src);
    assert.equal(response.status, 200);
    assert.equal(response.headers["content-type"], "image/png");
    assert.equal(icon.type, "image/png");
    assert.equal((await call(port, icon.src, {})).status, 401);
  }
}

async function probeMusic(port) {
  const dir = "apps/web/dist/assets";
  const tracks = (await readdir(dir)).filter((name) => name.endsWith(".mp3"));
  assert.equal(tracks.length, 4);
  for (const track of tracks) {
    const path = "/assets/" + track;
    const { size } = await stat(join(dir, track));
    const range = (bytes) => call(port, path, { ...player, Range: "bytes=" + bytes });
    assert.equal((await call(port, path, { Range: "bytes=0-9" })).status, 401);
    const head = await range("0-9");
    assert.equal(head.status, 206);
    assert.equal(head.headers["content-type"], "audio/mpeg");
    assert.equal(head.headers["accept-ranges"], "bytes");
    assert.equal(head.headers["content-range"], "bytes 0-9/" + size);
    assert.equal(head.headers["content-length"], "10");
    const tail = await range("-20");
    assert.equal(tail.headers["content-length"], "20");
    assert.equal(tail.text, (await range(size - 20 + "-")).text);
    const invalid = await range(size + "-");
    assert.equal(invalid.status, 416);
    assert.equal(invalid.headers["content-range"], "bytes */" + size);
  }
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

async function probeLobby(port) {
  const sockets = new Set();
  function peer(user, name, token) {
    const path = token ? "/online/play?token=" + token : "/online?player=Forged";
    const socket = new WebSocket(
      "ws://127.0.0.1:" + port + path,
      {
        origin,
        headers: {
          Host: host,
          "X-Auth-User": user,
          "X-Auth-Name": Buffer.from(name).toString("latin1"),
        },
      },
    );
    sockets.add(socket);
    const messages = on(socket, "message", { close: ["close"] });
    return {
      socket,
      send: (action) => socket.send(JSON.stringify(action)),
      async until(predicate) {
        while (true) {
          const message = await messages.next();
          assert.ok(!message.done, "Socket closed before expected state");
          const state = JSON.parse(message.value[0]);
          if (predicate(state))
            return state;
        }
      },
    };
  }
  const hostUser = "account-one";
  const guestUser = "account-two";
  const ticket = (state) => state.lobby?.ticket;
  try {
    const a = peer(hostUser, "Alex");
    const b = peer(guestUser, "Zoë");
    const state = await a.until((s) => s.people.length === 1);
    assert.equal(state.me.name, "Alex");
    assert.equal(state.people[0].name, "Zoë");
    assert.doesNotMatch(JSON.stringify(state), /account-|Forged/);
    const options = { first: "Guest", weather: "Snow" };
    a.send({ type: "create", options });
    const lobby = (await a.until((s) => s.lobby)).lobby.id;
    a.send({ type: "invite", lobby, player: state.people[0].id });
    b.send({ type: "accept", invitation: (await b.until((s) => s.invite)).invite.id });
    await b.until((s) => s.lobby?.id === lobby);
    b.send({ type: "ready", lobby, active: true, options });
    await a.until((s) => s.lobby?.ready);
    a.send({ type: "start", lobby });
    const home = ticket(await a.until(ticket));
    const away = ticket(await b.until(ticket));
    assert.equal(home.weather, "Snow");
    assert.equal(away.side, "away");
    const wrong = peer(guestUser, "Zoë", home.token);
    assert.equal((await once(wrong.socket, "close"))[0], 1008);

    const players = [peer(hostUser, "Alex", home.token), peer(guestUser, "Zoë", away.token)];
    const checks = await Promise.all(
      players.map(async (client) => {
        await client.until((s) => s.connected);
        client.send({ type: "ready", active: true });
        const { epoch, game } = await client.until((s) => s.playing);
        assert.equal(game.service.seat, "away:1");
        client.send({ type: "input", epoch, tick: 1, samples: [[0, 0, 0, 0, 1], [0, 0, 0, 0, 1]] });
        return (await client.until((s) => s.type === "frame" && s.tick === 2)).check;
      }),
    );
    assert.ok(checks[0] !== undefined && checks[0] === checks[1]);

    const closed = Promise.all([once(a.socket, "close"), once(b.socket, "close")]);
    a.socket.close();
    b.socket.close();
    await closed;
    const back = peer(guestUser, "Zoë");
    const next = ticket(await back.until(ticket));
    assert.notEqual(next.token, away.token);
    const rejoined = peer(guestUser, "Zoë", next.token);
    const restored = await rejoined.until((s) => s.type === "state");
    assert.equal(restored.game.tick, 2);
    assert.equal(restored.playing, false);
    const owner = peer(hostUser, "Alex");
    await owner.until(ticket);
    back.send({ type: "return", lobby });
    await owner.until((s) => s.lobby && !ticket(s) && !s.lobby.ready);
    back.send({ type: "leave", lobby });
    await owner.until((s) => s.lobby && !s.lobby.guest);
    owner.send({ type: "leave", lobby });
    await owner.until((s) => !s.lobby);
  } finally {
    for (const socket of sockets)
      socket.close();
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
    for (const path of ["/", "/lab", "/api/me", "/app.webmanifest", "/icon.svg"])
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
    await probeDesktopApp(port, page.text);
    const asset = page.text.match(/src="(\/assets\/[^"]+\.js)"/)[1];
    assert.equal((await call(port, asset, {})).status, 401);
    assert.match((await call(port, asset)).headers["cache-control"], /immutable/);
    const path = "/api/me/character";
    const body = JSON.stringify({ character: "v1-1322312" });
    const auth = { ...player, Origin: origin };
    assert.equal((await call(port, path, player, body)).status, 403);
    assert.equal((await call(port, path, auth, "{}")).status, 400);
    assert.equal((await call(port, path, auth, '{"character":"v1-1922312"}')).status, 400);
    assert.equal((await call(port, path, auth, "x".repeat(513))).status, 400);
    assert.equal((await call(port, path, auth, body)).text, body);
    assert.equal(
      (await call(port, "/api/me", { "X-Auth-User": "player-two" })).text,
      '{"character":null}',
    );

    const db = new DatabaseSync(join(dir, "tabletennis.sqlite"));
    assert.equal(db.prepare("PRAGMA journal_mode").get().journal_mode, "wal");
    db.exec("BEGIN IMMEDIATE");
    const blocked = call(port, path, auth, '{"character":"v1-0001000"}');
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
    await probeMusic(port);
    await probeLobby(port);
    await server.stop();
    server = await start(dir);
    assert.equal((await call(server.port, "/api/me")).text, body);
  },
);
