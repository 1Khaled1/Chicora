// Fonts are bundled and served from the site itself (no Google Fonts: no third-party request,
// no SRI gap, stricter CSP). Only the Latin and Arabic subsets are loaded.
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-500.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "./styles/main.css";
import { applyLang, t } from "./i18n";
import { html, mount } from "./lib/html";
import { accountPage } from "./pages/admin/account";
import { adminsPage } from "./pages/admin/admins";
import { dashboardPage } from "./pages/admin/dashboard";
import { orderDetailPage, ordersAdminPage } from "./pages/admin/orders";
import { trackPage } from "./pages/shop/track";
import { departmentsPage } from "./pages/admin/departments";
import { deptAdminPage } from "./pages/admin/products";
import { taxonomyPage } from "./pages/admin/taxonomy";
import { loginPage } from "./pages/auth/login";
import { resetPage } from "./pages/auth/reset";
import { cartPage } from "./pages/shop/cart";
import { catalogPage } from "./pages/shop/catalog";
import { homePage } from "./pages/shop/home";
import { productPage } from "./pages/shop/product";
import { fallback, navigate, onRendered, route, startRouter } from "./router";
import { loadDepartments, loadUser } from "./state";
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
route("/admin/dept/:key", deptAdminPage);
route("/admin/departments", departmentsPage);
// old links from before departments became data
for (const k of ["fashion", "appliances", "accessories"]) route(`/admin/${k}`, () => navigate(`/admin/dept/${k}`));
route("/admin/products", () => navigate("/admin/dept/fashion"));
route("/admin/catalog", taxonomyPage);
route("/admin/orders", ordersAdminPage);
route("/admin/orders/:id", orderDetailPage);
route("/suivi", trackPage);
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
  await Promise.all([loadUser(), loadDepartments()]);
  renderShell();
  startRouter();
})();
