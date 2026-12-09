import "./styles/main.css";
import { applyLang, t } from "./i18n";
import { html, mount } from "./lib/html";
import { accountPage } from "./pages/admin/account";
import { adminsPage } from "./pages/admin/admins";
import { dashboardPage } from "./pages/admin/dashboard";
import { ordersAdminPage } from "./pages/admin/orders";
import { accessoriesAdminPage, appliancesAdminPage, fashionAdminPage } from "./pages/admin/products";
import { taxonomyPage } from "./pages/admin/taxonomy";
import { loginPage } from "./pages/auth/login";
import { resetPage } from "./pages/auth/reset";
import { cartPage } from "./pages/shop/cart";
import { catalogPage } from "./pages/shop/catalog";
import { homePage } from "./pages/shop/home";
import { productPage } from "./pages/shop/product";
import { fallback, onRendered, route, startRouter } from "./router";
import { loadUser } from "./state";
import { icon } from "./ui/icons";
import { closeDrawer, markActive, renderShell } from "./ui/layout";

applyLang();

route("/", homePage);
route("/shop", catalogPage);
route("/product/:id", productPage);
route("/cart", cartPage);
route("/login", loginPage);
route("/reset-password", resetPage);
route("/admin", dashboardPage);
route("/admin/fashion", fashionAdminPage);
route("/admin/appliances", appliancesAdminPage);
route("/admin/accessories", accessoriesAdminPage);
route("/admin/products", fashionAdminPage); // old link
route("/admin/catalog", taxonomyPage);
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
})();
