import { mount } from "svelte";

import Game from "./design/Game.svelte";
import "./app.css";

const target = document.getElementById("app");
if (!target)
  throw new Error("Missing app mount point");

// Keep bookmarked inspection links working after moving the tools to /lab.
if (
  location.pathname === "/" &&
  /^#(court|controls|flight|character|rally|serve|machine|match)$/.test(location.hash)
)
  history.replaceState(null, "", "/lab" + location.search + location.hash);

if (location.pathname === "/lab" || location.pathname === "/lab/") {
  void import("./Lab.svelte").then(({ default: Lab }) => mount(Lab, { target }));
} else {
  mount(Game, { target });
}
