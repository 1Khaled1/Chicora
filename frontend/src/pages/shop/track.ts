import { api, ApiError, type OrderStatus } from "../../api";
import { date, loc, money, t, tErr } from "../../i18n";
import type { Key } from "../../i18n/fr";
import { $, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { icon } from "../../ui/icons";
import { showCurrentStep } from "../admin/orders";

interface Tracked {
  number: string;
  status: OrderStatus;
  created_at: number;
  history: { status: OrderStatus; at: number }[];
  carrier: string;
  tracking_number: string;
  total: number;
  city: string;
  items: { name_fr: string; name_ar: string; size: string; qty: number; unit_price: number }[];
}

const FLOW: OrderStatus[] = ["pending", "confirmed", "preparing", "handed_over", "tracking_available", "in_delivery", "delivered"];
const label = (s: string) => t(`status.${s}` as Key);

/** #/suivi — a customer follows an order with its number and the phone used to place it. */
export async function trackPage({ view, query }: Ctx) {
  let saved: { number?: string; phone?: string } = {};
  try {
    saved = JSON.parse(localStorage.getItem("chicora.lastOrder") || "{}");
  } catch {
    /* nothing saved */
  }
  const number = query.get("n") || saved.number || "";
  const phone = saved.number === number ? saved.phone || "" : "";

  mount(
    view,
    html`<div class="track-wrap">
      <form class="glass card-pad track-form" id="tform" novalidate>
        <h1>${icon("truck")} ${t("track.title")}</h1>
        <p class="muted">${t("track.lead")}</p>
        <label>${t("track.number")}<input name="number" required maxlength="20" value="${number}" placeholder="CH-261214-AB2C" dir="ltr" autocapitalize="characters" /></label>
        <label>${t("track.phone")}<input name="phone" type="tel" required maxlength="20" value="${phone}" placeholder="+216 …" dir="ltr" autocomplete="tel" /></label>
        <p class="form-error" role="alert"></p>
        <button class="btn primary wide" type="submit">${icon("search")} ${t("track.submit")}</button>
      </form>
      <div id="tresult" aria-live="polite"></div>
    </div>`,
  );
  const form = $<HTMLFormElement>("#tform", view)!;
  const out = $("#tresult", view)!;
  const lookup = async () => {
    const fd = new FormData(form);
    $(".form-error", form)!.textContent = "";
    try {
      const { order: o } = await api.post<{ order: Tracked }>("/orders/track", { number: fd.get("number"), phone: fd.get("phone") });
      const step = FLOW.indexOf(o.status);
      mount(
        out,
        html`<section class="glass card-pad track-result">
          <div class="section-head"><h2 class="mono">${o.number}</h2><span class="status-badge st-${o.status}">${label(o.status)}</span></div>
          ${o.status === "cancelled"
            ? ""
            : html`<ol class="stepper">${FLOW.map(
                (s, i) => html`<li class="${i < step ? "done" : i === step ? "current" : ""}">
                  <span class="dot-step">${i < step ? icon("check") : i + 1}</span><span>${label(s)}</span></li>`,
              )}</ol>`}
          ${o.tracking_number
            ? html`<p class="tracking-box">${icon("truck")} ${o.carrier ? html`${t("track.carrier")} : <b>${o.carrier}</b> · ` : ""}
                ${t("track.tracking")} : <b class="mono">${o.tracking_number}</b></p>`
            : ""}
          <ul class="order-items compact">${o.items.map(
            (it) => html`<li><span class="oi-name"><b>${loc(it, "name")}</b>
              <small class="muted">${it.size ? `${t("product.size")} ${it.size} · ` : ""}${it.qty} × ${money(it.unit_price)}</small></span></li>`,
          )}</ul>
          <div class="total"><span>${t("orders.total")}</span><b>${money(o.total)}</b></div>
          <h3>${t("orders.history")}</h3>
          <ol class="timeline">${[...o.history].reverse().map(
            (h) => html`<li><span class="tl-dot st-${h.status}"></span><div><b>${label(h.status)}</b><small class="muted">${date(h.at)}</small></div></li>`,
          )}</ol>
        </section>`,
      );
      showCurrentStep(out);
    } catch (err) {
      mount(out, html``);
      $(".form-error", form)!.textContent = tErr((err as ApiError).code);
    }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    lookup();
  };
  if (number && phone) lookup(); // coming back from the checkout on the same phone
}
