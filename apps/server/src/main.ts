import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import paths from "node:path";

import { attachDuels } from "./duels";
import { handler, identity } from "./http";
import { openProfiles } from "./profiles";

async function start(): Promise<void> {
  const origin = new URL(process.env.APP_ORIGIN ?? "");
  if (origin.protocol !== "https:" || origin.origin !== process.env.APP_ORIGIN)
    throw new Error("APP_ORIGIN must be the external HTTPS origin");
  const data = process.env.DATA_DIR;
  if (!data)
    throw new Error("Set DATA_DIR outside the release directory");
  await mkdir(data, { recursive: true, mode: 0o700 });
  const profiles = await openProfiles(paths.join(data, "tabletennis.sqlite"));
  const server = createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    handler(process.env.WEB_ROOT ?? "web", origin, profiles),
  );
  const stop = attachDuels(
    server,
    (req) => req.headers.origin === origin.origin ? identity(req, origin) : undefined,
  );
  server.listen(
    Number(process.env.PORT ?? 8021),
    "127.0.0.1",
    () => {
      const address = server.address();
      if (address && typeof address === "object") {
        process.send?.(address.port);
        process.stdout.write("Table Tennis listening on loopback port " + address.port + "\n");
      }
    },
  );
  function shutdown(): void {
    stop();
    server.close(() => profiles.close());
  }
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

void start();
