import { lang, setLang, t } from "../i18n";
import { $, $$, html, mount } from "../lib/html";
import { currentPath, render } from "../router";
import { cartCount, currentUser } from "../state";
import { icon, logoMark } from "./icons";

const THEME_KEY = "chicora.theme";

export function applyTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  document.documentElement.dataset.theme = saved === "light" ? "light" : "dark";
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  localStorage.setItem(THEME_KEY, next);
  document.documentElement.dataset.theme = next;
  renderShell();
}

const links = () => [
  { href: "#/", label: t("nav.home"), ic: "home" },
  { href: "#/shop", label: t("nav.shop"), ic: "shop" },
  { href: "#/shop?condition=new", label: t("nav.new"), ic: "sparkle" },
  { href: "#/shop?condition=used", label: t("nav.used"), ic: "recycle" },
];

export function renderShell() {
  const user = currentUser();
  const light = document.documentElement.dataset.theme === "light";
  const n = cartCount();

  mount(
    $("#header")!,
    html`<div class="header-bar glass">
      <button class="icon-btn hamburger" id="menu-open" aria-label="${t("nav.menu")}" aria-expanded="false" aria-controls="drawer">${icon("menu")}</button>
      <a class="brand" href="#/" aria-label="Chicora">${logoMark(34)}<span class="brand-text"><b>chicora</b><small>${t("brand.tagline")}</small></span></a>
      <nav class="top-nav" aria-label="Principal">
        ${links().map((l) => html`<a href="${l.href}" data-link>${l.label}</a>`)}
      </nav>
      <div class="header-actions">
        <button class="icon-btn hide-sm" id="lang-btn" aria-label="${t("nav.lang")}" title="${t("nav.lang")}">${icon("globe")}<span class="lang-code">${lang() === "fr" ? "ع" : "FR"}</span></button>
        <button class="icon-btn hide-sm" id="theme-btn" aria-label="${t("nav.theme")}" title="${t("nav.theme")}">${icon(light ? "moon" : "sun")}</button>
        <a class="icon-btn hide-sm" href="${user ? "#/admin" : "#/login"}" aria-label="${user ? t("nav.backoffice") : t("nav.login")}" title="${user ? t("nav.backoffice") : t("nav.login")}">${icon(user ? "dashboard" : "user")}</a>
        <a class="icon-btn cart-btn" href="#/cart" aria-label="${t("nav.cart")} (${n})">${icon("bag")}${n ? html`<span class="badge">${n}</span>` : ""}</a>
      </div>
    </div>`,
  );

  mount(
    $("#drawer")!,
    html`<div class="drawer-scrim" data-close></div>
    <aside class="drawer-panel glass" role="dialog" aria-modal="true" aria-label="${t("nav.menu")}">
      <div class="drawer-head">
        <span class="brand">${logoMark(30)}<b>chicora</b></span>
        <button class="icon-btn" data-close aria-label="${t("nav.close")}">${icon("close")}</button>
      </div>
      <nav class="drawer-nav">
        ${links().map((l) => html`<a href="${l.href}" data-link data-close>${icon(l.ic)}<span>${l.label}</span></a>`)}
        <a href="#/cart" data-link data-close>${icon("bag")}<span>${t("nav.cart")}</span>${n ? html`<span class="pill">${n}</span>` : ""}</a>
        <hr />
        <a href="${user ? "#/admin" : "#/login"}" data-link data-close>${icon(user ? "dashboard" : "user")}<span>${user ? t("nav.backoffice") : t("nav.login")}</span></a>
      </nav>
      <div class="drawer-foot">
        <button class="btn ghost" id="lang-btn-2">${icon("globe")}${t("nav.lang")}</button>
        <button class="btn ghost" id="theme-btn-2" aria-label="${t("nav.theme")}">${icon(light ? "moon" : "sun")}</button>
      </div>
    </aside>`,
  );

  mount(
    $("#footer")!,
    html`<div class="footer-inner">
      <span class="brand">${logoMark(26)}<b>chicora</b></span>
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
  $("#theme-btn")!.onclick = toggleTheme;
  $("#theme-btn-2")!.onclick = toggleTheme;
  $("#menu-open")!.onclick = openDrawer;
  $$("[data-close]", $("#drawer")!).forEach((el) => el.addEventListener("click", closeDrawer));
  markActive(currentPath());
}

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
    const active = href === full || (href === "#/shop" && path === "/shop" && !full.includes("condition="));
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

window.addEventListener("cart:change", () => renderShell());
