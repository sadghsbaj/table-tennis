import { mount } from "svelte";

import Review from "./Review.svelte";

// Separate Vite entry. Only published previews belong in this directory.
const files = import.meta.glob<string>(
  "/review/exports/*.{glb,png,jpg,webp}",
  {
    eager: true,
    query: "?url",
    import: "default",
  },
);
const assets = Object
  .entries(files)
  .map(
    ([path, url]) => ({
      name: path.slice(path.lastIndexOf("/") + 1),
      url,
    }),
  );
assets.sort((a, b) => b.name.localeCompare(a.name, "en", { numeric: true }));

const target = document.getElementById("app");
if (!target)
  throw new Error("Missing review mount point");
mount(Review, { target, props: { assets } });
