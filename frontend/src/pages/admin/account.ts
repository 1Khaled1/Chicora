import { api, ApiError } from "../../api";
import { t, tErr } from "../../i18n";
import { $, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { currentUser } from "../../state";
import { icon } from "../../ui/icons";
import { toast } from "../../ui/toast";
import { passwordField, wirePasswordToggles } from "../auth/login";
import { adminShell, boHead } from "./shell";

export async function accountPage(ctx: Ctx) {
  const main = await adminShell(ctx.view, "/admin/account");
  if (!main) return;
  const u = currentUser()!;
  mount(
    main,
    html`${boHead(t("bo.account"))}
    <div class="account-grid">
      <div class="glass card-pad">
        <p><b>${u.name}</b></p><p class="muted" dir="ltr">${u.email}</p><p>${t(`role.${u.role}`)}</p>
      </div>
      <form class="glass card-pad" id="pw" novalidate>
        <h2>${icon("key")} ${t("bo.change_password")}</h2>
        ${passwordField("current", t("bo.current_password"), "current-password")}
        ${passwordField("password", t("auth.new_password"), "new-password")}
        ${passwordField("confirm", t("auth.confirm_password"), "new-password")}
        <p class="hint">${t("auth.rules")}</p>
        <p class="form-error" role="alert"></p>
        <button class="btn primary" type="submit">${icon("check")} ${t("bo.save")}</button>
      </form>
    </div>`,
  );
  wirePasswordToggles(main);
  const form = $<HTMLFormElement>("#pw", main)!;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const err = $(".form-error", form)!;
    if (fd.get("password") !== fd.get("confirm")) return void (err.textContent = t("auth.mismatch"));
    try {
      await api.post("/auth/change-password", { current: fd.get("current"), password: fd.get("password") });
      form.reset();
      err.textContent = "";
      toast(t("bo.password_changed"));
    } catch (ex) {
      err.textContent = tErr((ex as ApiError).code);
    }
  };
}
