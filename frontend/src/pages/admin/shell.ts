import { api } from "../../api";
import { loc, t } from "../../i18n";
import { $, html, mount, type SafeHtml } from "../../lib/html";
import { navigate } from "../../router";
import { currentUser, loadAdminDepartments, loadUser, setUser } from "../../state";
import { icon } from "../../ui/icons";
import { renderShell } from "../../ui/layout";

/** Guards a backoffice page and renders the side navigation around it.
 *  Returns the content element, or null when the visitor was redirected. */
export async function adminShell(view: HTMLElement, active: string, opts: { superOnly?: boolean } = {}) {
  const user = await loadUser(true);
  if (!user) {
    navigate("/login");
    return null;
  }
  if (opts.superOnly && user.role !== "superadmin") {
    navigate("/admin");
    return null;
  }
  const departments = await loadAdminDepartments(); // includes hidden departments
  const items: [string, string, string][] = [
    ["/admin", "dashboard", t("bo.dashboard")],
    ["/admin/orders", "receipt", t("bo.orders")],
    ...departments.map((d) => [`/admin/dept/${d.key}`, d.icon, loc(d, "name")] as [string, string, string]),
    ["/admin/departments", "shop", t("bo.departments")],
    ["/admin/catalog", "tag", t("bo.taxonomy")],
    ...(user.role === "superadmin" ? ([["/admin/admins", "shield", t("bo.admins")]] as [string, string, string][]) : []),
    ["/admin/account", "key", t("bo.account")],
  ];
  mount(
    view,
    html`<div class="bo">
      <button type="button" class="btn bo-menu-btn" id="bo-menu" aria-expanded="false" aria-controls="bo-nav">
        ${icon("menu")} <span>${items.find(([h]) => h === active)?.[2] ?? t("bo.menu")}</span> ${icon("arrow", "rot-down")}</button>
      <nav class="bo-nav glass" id="bo-nav" aria-label="${t("nav.backoffice")}">
        <div class="bo-user"><span class="avatar" aria-hidden="true">${(user.name || user.email).slice(0, 1).toUpperCase()}</span>
          <div><b>${user.name}</b><small>${t(`role.${user.role}`)}</small></div></div>
        ${items.map(
          ([href, ic, label]) => html`<a href="#${href}" class="${href === active ? "active" : ""}" ${href === active ? html`aria-current="page"` : ""}>${icon(ic)}<span>${label}</span></a>`,
        )}
        <button class="bo-logout" id="logout">${icon("logout", "flip-rtl")}<span>${t("auth.logout")}</span></button>
      </nav>
      <section class="bo-main" id="bo-main"></section>
    </div>`,
  );
  // phones: the menu is a labelled list that opens from a button (no hidden sideways scrolling)
  const menuBtn = $("#bo-menu", view)!;
  menuBtn.onclick = () => {
    const open = view.querySelector(".bo")!.classList.toggle("menu-open");
    menuBtn.setAttribute("aria-expanded", String(open));
  };
  $("#logout", view)!.onclick = async () => {
    await api.post("/auth/logout").catch(() => {});
    setUser(null);
    renderShell();
    navigate("/login");
  };
  return $("#bo-main", view)!;
}

export function boHead(title: string, actions: SafeHtml | string = ""): SafeHtml {
  return html`<div class="bo-head"><h1>${title}</h1><div class="bo-actions">${actions}</div></div>`;
}

export const isSuper = () => currentUser()?.role === "superadmin";
