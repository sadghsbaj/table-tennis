import { fork } from "node:child_process";

import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite";

// Development only. One independent Node process per Vite instance,
// including parallel browser test runs. Never expose a second public port.
function duelServer(): Plugin {
  let stop: (() => void) | undefined;
  return {
    name: "duel-server",
    apply: "serve",
    closeBundle() {
      stop?.();
    },
    async configureServer(server) {
      const child = fork(
        "start.mjs",
        [],
        {
          cwd: new URL("../server/", import.meta.url),
          env: { ...process.env, PORT: "0" },
          execArgv: [],
        },
      );
      stop = () => child.kill();
      const port = await new Promise<number>((resolve, reject) => {
        child.once("message", (value) => resolve(Number(value)));
        child.once("error", reject);
        child.once("exit", () => reject(new Error("Duel server exited before listening")));
      });
      server.config.server.proxy = {
        ...server.config.server.proxy,
        "/online": { target: "ws://127.0.0.1:" + port, ws: true },
        "/lab/socket": { target: "ws://127.0.0.1:" + port, ws: true },
      };
    },
  };
}

export default defineConfig(
  ({ mode }) => ({
    cacheDir: mode === "e2e" ? "node_modules/.vite-e2e" : undefined,
    plugins: [svelte(), duelServer()],
    // Discover the lazy player rig before the first multiplayer page loads.
    optimizeDeps: {
      include: ["three/addons/utils/SkeletonUtils.js", "three/addons/loaders/GLTFLoader.js"],
    },
    // Keep the Three.js modules cacheable across changes to the game and UI.
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: "three-core", test: /three\.core\.js$/ },
              { name: "three-webgl", test: /three\.module\.js$/ },
            ],
          },
        },
      },
    },
  }),
);
