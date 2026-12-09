import "./styles/main.css";
import { applyLang, t } from "./i18n";
import { html, mount } from "./lib/html";
import { accountPage } from "./pages/admin/account";
import { adminsPage } from "./pages/admin/admins";
import { dashboardPage } from "./pages/admin/dashboard";
import { ordersAdminPage } from "./pages/admin/orders";
import { productsAdminPage } from "./pages/admin/products";
import { loginPage } from "./pages/auth/login";
import { resetPage } from "./pages/auth/reset";
import { cartPage } from "./pages/shop/cart";
import { catalogPage } from "./pages/shop/catalog";
import { homePage } from "./pages/shop/home";
import { productPage } from "./pages/shop/product";
import { fallback, onRendered, route, startRouter } from "./router";
import { loadUser } from "./state";
import { icon } from "./ui/icons";
import { applyTheme, closeDrawer, markActive, renderShell } from "./ui/layout";
import { initSpotlight } from "./ui/spotlight";

applyTheme();
applyLang();

route("/", homePage);
route("/shop", catalogPage);
route("/product/:id", productPage);
route("/cart", cartPage);
route("/login", loginPage);
route("/reset-password", resetPage);
route("/admin", dashboardPage);
route("/admin/products", productsAdminPage);
route("/admin/orders", ordersAdminPage);
route("/admin/admins", adminsPage);
route("/admin/account", accountPage);
fallback(({ view }) =>
  mount(view, html`<div class="empty glass">${icon("alert")}<h1>${t("nf.title")}</h1><a class="btn primary" href="#/">${t("nf.back")}</a></div>`),
);
onRendered((path) => {
  closeDrawer();
  markActive(path);
  document.body.classList.toggle("in-admin", path.startsWith("/admin"));
});

// The skip link must not change the hash (that is the router's job).
document.querySelector(".skip")?.addEventListener("click", (e) => {
  e.preventDefault();
  document.getElementById("view")?.focus();
});

(async () => {
  await loadUser();
  renderShell();
  startRouter();
  initSpotlight();
  // Three.js is ~150 kB: load it after the first paint, the CSS gradient covers until then.
  const canvas = document.getElementById("bg") as HTMLCanvasElement;
  const boot = () => import("./three/background").then((m) => m.startBackground(canvas));
  if ("requestIdleCallback" in window) requestIdleCallback(boot, { timeout: 1200 });
  else setTimeout(boot, 200);
})();
