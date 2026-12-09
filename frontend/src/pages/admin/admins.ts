import { api, ApiError, type User } from "../../api";
import { date, t, tErr } from "../../i18n";
import { $, $$, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { currentUser } from "../../state";
import { icon } from "../../ui/icons";
import { toast } from "../../ui/toast";
import { passwordField, wirePasswordToggles } from "../auth/login";
import { adminShell, boHead } from "./shell";

export async function adminsPage(ctx: Ctx) {
  const main = await adminShell(ctx.view, "/admin/admins", { superOnly: true });
  if (!main) return;
  const { admins } = await api.get<{ admins: User[] }>("/admins");
  const me = currentUser()!;

  mount(
    main,
    html`${boHead(t("bo.admins"))}
    <form class="create-admin glass" id="create" novalidate>
      <h2>${icon("plus")} ${t("bo.new_admin")}</h2>
      <div class="form-grid">
        <label>${t("bo.name")}<input name="name" required maxlength="80" autocomplete="off" /></label>
        <label>${t("auth.email")}<input name="email" type="email" required maxlength="254" autocomplete="off" dir="ltr" /></label>
        ${passwordField("password", t("bo.temp_password"), "new-password")}
        <label>${t("bo.role")}<select name="role">
          <option value="admin">${t("role.admin")}</option><option value="superadmin">${t("role.superadmin")}</option></select></label>
      </div>
      <p class="hint">${t("auth.rules")}</p>
      <p class="form-error" role="alert"></p>
      <button class="btn primary" type="submit">${icon("check")} ${t("bo.save")}</button>
    </form>

    <div class="table-wrap glass" tabindex="0" role="region" aria-label="${t("bo.admins")}">
      <table class="table">
        <thead><tr><th scope="col">${t("bo.name")}</th><th scope="col">${t("bo.role")}</th><th scope="col">${t("bo.status")}</th>
          <th scope="col">${t("bo.last_login")}</th><th scope="col"></th></tr></thead>
        <tbody>${admins.map((a) => {
          const self = a.id === me.id;
          return html`<tr class="${a.status === "suspended" ? "is-suspended" : ""}">
            <th scope="row">${a.name}${self ? html` <span class="pill">${t("bo.you")}</span>` : ""}<small dir="ltr">${a.email}</small></th>
            <td>${t(`role.${a.role}`)}</td>
            <td><span class="dot ${a.status === "active" ? "ok" : "off"}"></span>${a.status === "active" ? t("bo.active_status") : t("bo.suspended_status")}</td>
            <td><small>${date(a.last_login_at)}</small></td>
            <td class="row-actions">
              ${self
                ? ""
                : html`${a.status === "active"
                    ? html`<button class="btn sm ghost" data-suspend="${a.id}" data-email="${a.email}">${icon("pause")} ${t("bo.suspend")}</button>`
                    : html`<button class="btn sm ghost" data-activate="${a.id}">${icon("play", "flip-rtl")} ${t("bo.activate")}</button>`}
                  <button class="btn sm ghost" data-reset="${a.id}">${icon("key")} ${t("bo.reset_link")}</button>`}
            </td>
          </tr>`;
        })}</tbody>
      </table>
    </div>
    <dialog class="modal glass glass-strong" id="rdlg"></dialog>`,
  );
  wirePasswordToggles(main);

  const reload = () => adminsPage(ctx);
  const act = async (fn: () => Promise<unknown>, ok = t("bo.saved")) => {
    try {
      await fn();
      toast(ok);
      reload();
    } catch (e) {
      toast(tErr((e as ApiError).code), "error");
    }
  };

  const form = $<HTMLFormElement>("#create", main)!;
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admins", Object.fromEntries(new FormData(form).entries()));
      toast(t("bo.admin_created"));
      reload();
    } catch (err) {
      $(".form-error", form)!.textContent = tErr((err as ApiError).code);
    }
  };

  $$<HTMLButtonElement>("[data-suspend]", main).forEach(
    (b) =>
      (b.onclick = () => {
        if (confirm(t("bo.confirm_suspend", { email: b.dataset.email! }))) act(() => api.post(`/admins/${b.dataset.suspend}/suspend`));
      }),
  );
  $$<HTMLButtonElement>("[data-activate]", main).forEach((b) => (b.onclick = () => act(() => api.post(`/admins/${b.dataset.activate}/activate`))));
  $$<HTMLButtonElement>("[data-reset]", main).forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          const { reset_path } = await api.post<{ reset_path: string }>(`/admins/${b.dataset.reset}/reset-password`);
          showResetLink(main, `${location.origin}${reset_path}`);
        } catch (e) {
          toast(tErr((e as ApiError).code), "error");
        }
      }),
  );
}

function showResetLink(main: HTMLElement, url: string) {
  const dlg = $<HTMLDialogElement>("#rdlg", main)!;
  mount(
    dlg,
    html`<div class="modal-head"><h2>${icon("key")} ${t("bo.reset_link")}</h2>
      <button class="icon-btn" id="rclose" aria-label="${t("nav.close")}">${icon("close")}</button></div>
    <p>${t("bo.reset_link_info")}</p>
    <div class="copy-row"><input readonly value="${url}" dir="ltr" aria-label="${t("bo.reset_link")}" /><button class="btn primary" id="rcopy">${icon("copy")} ${t("bo.copy")}</button></div>`,
  );
  $("#rclose", dlg)!.onclick = () => dlg.close();
  $("#rcopy", dlg)!.onclick = async () => {
    const input = $<HTMLInputElement>("input", dlg)!;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      input.select();
      document.execCommand("copy");
    }
    toast(t("bo.copied"));
  };
  dlg.showModal();
}
