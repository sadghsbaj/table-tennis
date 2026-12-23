import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [svelte()],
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
});
