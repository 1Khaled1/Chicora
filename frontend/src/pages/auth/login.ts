import { api, ApiError, type User } from "../../api";
import { t, tErr } from "../../i18n";
import { $, html, mount, type SafeHtml } from "../../lib/html";
import { navigate, type Ctx } from "../../router";
import { currentUser, setUser } from "../../state";
import { sizeBeams } from "../../ui/beam";
import { icon, logoMark } from "../../ui/icons";
import { renderShell } from "../../ui/layout";

export function passwordField(name: string, label: string, autocomplete: string): SafeHtml {
  return html`<label>${label}
    <span class="pw-wrap">
      <input name="${name}" type="password" required autocomplete="${autocomplete}" maxlength="128" dir="ltr" />
      <button type="button" class="icon-btn sm pw-toggle" aria-label="${t("auth.show")}" aria-pressed="false">${icon("eye")}</button>
    </span></label>`;
}

export function wirePasswordToggles(root: HTMLElement) {
  root.querySelectorAll<HTMLButtonElement>(".pw-toggle").forEach((b) => {
    b.onclick = () => {
      const input = b.previousElementSibling as HTMLInputElement;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      b.setAttribute("aria-pressed", String(show));
    };
  });
}

export async function loginPage({ view }: Ctx) {
  if (currentUser()) return navigate("/admin");
  mount(
    view,
    html`<div class="auth-wrap">
      <form class="auth-card glass glass-strong" id="login" novalidate>
        <svg class="beam" aria-hidden="true"><rect pathLength="100" rx="26" ry="26" /></svg>
        <div class="auth-logo">${logoMark(56)}</div>
        <h1>${t("auth.title")}</h1>
        <p class="muted">${t("auth.subtitle")}</p>
        <label>${t("auth.email")}<input name="email" type="email" required autocomplete="username" maxlength="254" dir="ltr" /></label>
        ${passwordField("password", t("auth.password"), "current-password")}
        <p class="form-error" role="alert"></p>
        <button class="btn primary wide" type="submit">${icon("key")} ${t("auth.submit")}</button>
        <p class="hint">${t("auth.forgot")}</p>
      </form>
    </div>`,
  );
  sizeBeams(view);
  wirePasswordToggles(view);

  const form = $<HTMLFormElement>("#login", view)!;
  (form.elements.namedItem("email") as HTMLInputElement).focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const btn = form.querySelector("button[type=submit]") as HTMLButtonElement;
    btn.disabled = true;
    try {
      const { user } = await api.post<{ user: User }>("/auth/login", {
        email: fd.get("email"),
        password: fd.get("password"),
      });
      setUser(user);
      renderShell();
      navigate("/admin");
    } catch (err) {
      $(".form-error", form)!.textContent = tErr((err as ApiError).code);
      form.classList.remove("shake");
      void form.offsetWidth;
      form.classList.add("shake");
      btn.disabled = false;
    }
  };
}
