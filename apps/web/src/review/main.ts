import { mount } from "svelte";

import Review from "./Review.svelte";

// Separate Vite entry. Only published previews belong in this directory.
const files = (import.meta as ImportMeta).glob<string>(
  "/review/exports/*.{glb,png,jpg,webp}",
  {
    query: "?url",
    import: "default",
  },
);
const assets = await Promise.all(
  Object
    .entries(files)
    .map(
      async ([path, load]) => ({
        name: path.slice(path.lastIndexOf("/") + 1),
        url: await load(),
      }),
    ),
);
assets.sort((a, b) => b.name.localeCompare(a.name, "en", { numeric: true }));

const target = document.getElementById("app");
if (!target)
  throw new Error("Missing review mount point");
mount(Review, { target, props: { assets } });
