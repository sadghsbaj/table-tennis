import { createServer } from "node:http";

import { attachDuels } from "./duels";

// Only the Vite child process accepts local seats without SSO.
const server = createServer((_, response) => response.writeHead(404).end());
attachDuels(server, (req) => {
  const { origin, host } = req.headers;
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host)
    return;
  const alias = new URLSearchParams(req.url?.split("?")[1]).get("player");
  if (alias && /^[a-zA-Z0-9-]{1,24}$/.test(alias)) {
    req.headers["x-auth-name"] = alias;
    return "dev-" + alias;
  }
  return "dev";
});
server.listen(
  Number(process.env.PORT ?? 8787),
  "127.0.0.1",
  () => {
    const address = server.address();
    if (address && typeof address === "object")
      process.send?.(address.port);
  },
);
process.on("disconnect", () => process.exit());
