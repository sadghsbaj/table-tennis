import { createServer } from "node:http";

import { attachDuels } from "./duels";

// Only the Vite child process accepts local seats without SSO.
const server = createServer((_, response) => response.writeHead(404).end());
attachDuels(server, ({ headers }) => {
  const origin = headers.origin;
  return (
    origin && URL.canParse(origin) && new URL(origin).host === headers.host ? "dev" : undefined
  );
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
