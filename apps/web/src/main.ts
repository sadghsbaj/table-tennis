import { mount } from "svelte";

import App from "./App.svelte";
import "./app.css";

const target = document.getElementById("app");
if (!target)
  throw new Error("Missing app mount point");

if (location.pathname === "/design" || location.pathname === "/design/") {
  void import("./design/Design.svelte").then(({ default: Design }) => mount(Design, { target }));
} else {
  mount(App, { target });
}
