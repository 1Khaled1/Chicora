import { lang, loc, setLang, t } from "../i18n";
import { $, $$, html, mount } from "../lib/html";
import { currentPath, render } from "../router";
import { cartCount, currentUser, depts } from "../state";
import { icon, logoMark } from "./icons";

const links = () => [
  { href: "#/", label: t("nav.home"), ic: "home" },
  // one tab per department, as configured in the backoffice (Rayons & catégories)
  ...depts().map((d) => ({ href: `#/shop?department=${d.key}`, label: loc(d, "name"), ic: d.icon })),
  { href: "#/shop?condition=new", label: t("nav.new"), ic: "sparkle" },
  { href: "#/shop?condition=used", label: t("nav.used"), ic: "recycle" },
];

export function renderShell() {
  const user = currentUser();
  const n = cartCount();

  mount(
    $("#header")!,
    html`<div class="header-bar">
      <button class="icon-btn hamburger" id="menu-open" aria-label="${t("nav.menu")}" aria-expanded="false" aria-controls="drawer">${icon("menu")}</button>
      <a class="brand" href="#/" aria-label="Chicora">${logoMark(34)}<span class="brand-text"><b>chicora</b><small>${t("brand.tagline")}</small></span></a>
      <nav class="top-nav" aria-label="Principal">
        ${links().map((l) => html`<a href="${l.href}" data-link>${l.label}</a>`)}
      </nav>
      <div class="header-actions">
        <button class="icon-btn hide-sm" id="lang-btn" aria-label="${t("nav.lang")}" title="${t("nav.lang")}">${icon("globe")}<span class="lang-code">${lang() === "fr" ? "ع" : "FR"}</span></button>
        <a class="icon-btn hide-sm" href="${user ? "#/admin" : "#/login"}" aria-label="${user ? t("nav.backoffice") : t("nav.login")}" title="${user ? t("nav.backoffice") : t("nav.login")}">${icon(user ? "dashboard" : "user")}</a>
        <a class="icon-btn cart-btn" href="#/cart" aria-label="${t("nav.cart")} (${n})">${icon("bag")}${n ? html`<span class="badge">${n}</span>` : ""}</a>
      </div>
    </div>`,
  );

  mount(
    $("#drawer")!,
    html`<div class="drawer-scrim" data-close></div>
    <aside class="drawer-panel" role="dialog" aria-modal="true" aria-label="${t("nav.menu")}">
      <div class="drawer-head">
        <span class="brand">${logoMark(30)}<b>chicora</b></span>
        <button class="icon-btn" data-close aria-label="${t("nav.close")}">${icon("close")}</button>
      </div>
      <nav class="drawer-nav">
        ${links().map((l) => html`<a href="${l.href}" data-link data-close>${icon(l.ic)}<span>${l.label}</span></a>`)}
        <a href="#/suivi" data-link data-close>${icon("truck")}<span>${t("track.title")}</span></a>
        <a href="#/cart" data-link data-close>${icon("bag")}<span>${t("nav.cart")}</span>${n ? html`<span class="pill">${n}</span>` : ""}</a>
        <hr />
        <a href="${user ? "#/admin" : "#/login"}" data-link data-close>${icon(user ? "dashboard" : "user")}<span>${user ? t("nav.backoffice") : t("nav.login")}</span></a>
      </nav>
      <div class="drawer-foot">
        <button class="btn ghost" id="lang-btn-2">${icon("globe")}${t("nav.lang")}</button>
      </div>
    </aside>`,
  );

  mount(
    $("#footer")!,
    html`<div class="footer-inner">
      <span class="brand">${logoMark(26)}<b>chicora</b></span>
      <a class="link" href="#/suivi">${icon("truck")} ${t("track.title")}</a>
      <span>© ${new Date().getFullYear()} Chicora. ${t("footer.rights")} ${t("footer.made")}</span>
    </div>`,
  );

  const switchLang = () => {
    setLang(lang() === "fr" ? "ar" : "fr");
    renderShell();
    render();
  };
  $("#lang-btn")!.onclick = switchLang;
  $("#lang-btn-2")!.onclick = switchLang;
  $("#menu-open")!.onclick = openDrawer;
  $$("[data-close]", $("#drawer")!).forEach((el) => el.addEventListener("click", closeDrawer));
  markActive(currentPath());
  fitNav();
}

/** With many departments the menu may not fit: fall back to the hamburger instead of wrapping. */
function fitNav() {
  const header = $("#header")!;
  header.classList.remove("nav-tight", "nav-compact");
  const nav = $(".top-nav", header);
  const overflows = () => !!nav && nav.scrollWidth > nav.clientWidth + 1;
  if (!overflows()) return;
  header.classList.add("nav-tight"); // 1) drop the tagline, tighter links
  if (overflows()) header.classList.add("nav-compact"); // 2) hamburger
}
let fitTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(fitTimer);
  fitTimer = window.setTimeout(fitNav, 80);
});
document.fonts?.ready.then(fitNav);

function openDrawer() {
  const d = $("#drawer")!;
  d.classList.add("open");
  $("#menu-open")!.setAttribute("aria-expanded", "true");
  document.body.classList.add("no-scroll");
  ($(".drawer-nav a", d) as HTMLElement | null)?.focus();
}

export function closeDrawer() {
  const d = $("#drawer");
  if (!d?.classList.contains("open")) return;
  d.classList.remove("open");
  $("#menu-open")?.setAttribute("aria-expanded", "false");
  document.body.classList.remove("no-scroll");
  ($("#menu-open") as HTMLElement | null)?.focus();
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeDrawer();
});

export function markActive(path: string) {
  const full = location.hash || "#/";
  $$<HTMLAnchorElement>("[data-link]").forEach((a) => {
    const href = a.getAttribute("href")!;
    // A shop link is active when every filter it sets matches the current URL.
    const [hp, hq = ""] = href.slice(1).split("?");
    const cur = new URLSearchParams(full.split("?")[1] || "");
    const active =
      href === full ||
      (hp === path && hp !== "/" && !!hq && [...new URLSearchParams(hq)].every(([k, v]) => cur.get(k) === v));
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

window.addEventListener("cart:change", () => renderShell());
