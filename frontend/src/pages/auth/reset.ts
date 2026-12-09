import { api, ApiError } from "../../api";
import { t, tErr } from "../../i18n";
import { $, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { icon, logoMark } from "../../ui/icons";
import { passwordField, wirePasswordToggles } from "./login";

export async function resetPage({ view, query }: Ctx) {
  const token = query.get("token") || "";
  let email = "";
  try {
    email = (await api.get<{ email: string }>(`/auth/reset-password/check?token=${encodeURIComponent(token)}`)).email;
  } catch {
    mount(view, html`<div class="auth-wrap"><div class="auth-card glass">${icon("alert")}<p>${t("err.invalid_token")}</p>
      <a class="btn" href="#/login">${t("nav.login")}</a></div></div>`);
    return;
  }

  mount(
    view,
    html`<div class="auth-wrap">
      <form class="auth-card glass glass-strong" id="reset" novalidate>
        <div class="auth-logo">${logoMark(56)}</div>
        <h1>${t("auth.reset_title")}</h1>
        <p class="muted" dir="auto">${t("auth.reset_for", { email })}</p>
        ${passwordField("password", t("auth.new_password"), "new-password")}
        ${passwordField("confirm", t("auth.confirm_password"), "new-password")}
        <p class="hint">${t("auth.rules")}</p>
        <p class="form-error" role="alert"></p>
        <button class="btn primary wide" type="submit">${icon("check")} ${t("auth.reset_submit")}</button>
      </form>
    </div>`,
  );
  wirePasswordToggles(view);
  const form = $<HTMLFormElement>("#reset", view)!;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const err = $(".form-error", form)!;
    if (fd.get("password") !== fd.get("confirm")) return void (err.textContent = t("auth.mismatch"));
    try {
      await api.post("/auth/reset-password", { token, password: fd.get("password") });
      mount(view, html`<div class="auth-wrap"><div class="auth-card glass">${icon("check")}<p>${t("auth.reset_done")}</p>
        <a class="btn primary" href="#/login">${t("nav.login")}</a></div></div>`);
    } catch (ex) {
      err.textContent = tErr((ex as ApiError).code);
    }
  };
}
