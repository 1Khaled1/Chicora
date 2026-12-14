import { html, mount } from "../lib/html";
import { icon } from "./icons";

export function toast(message: string, kind: "ok" | "error" = "ok") {
  let host = document.getElementById("toasts");
  if (!host) {
    host = document.createElement("div");
    host.id = "toasts";
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
    document.body.append(host);
  }
  host.replaceChildren(); // never stack messages over the content
  const el = document.createElement("div");
  el.className = `toast glass toast-${kind}`;
  mount(el, html`${icon(kind === "ok" ? "check" : "alert")}<span>${message}</span>`);
  host.append(el);
  setTimeout(() => el.classList.add("out"), 3200);
  setTimeout(() => el.remove(), 3600);
}
