import { api, ApiError, type Order, type OrderItem, type OrderStatus } from "../../api";
import { date, loc, money, t, tErr } from "../../i18n";
import type { Key } from "../../i18n/fr";
import { $, html, mount, type SafeHtml } from "../../lib/html";
import { navigate, type Ctx } from "../../router";
import { attachCombobox } from "../../ui/combobox";
import { garment } from "../../ui/garment";
import { icon } from "../../ui/icons";
import { toast } from "../../ui/toast";
import { adminShell, boHead } from "./shell";

/** The delivery steps, in order. Cancelled is outside the flow. */
export const FLOW: OrderStatus[] = ["pending", "confirmed", "preparing", "handed_over", "tracking_available", "in_delivery", "delivered"];
const FILTERS = ["to_process", "", ...FLOW, "cancelled"] as const;
const CARRIERS = ["Rapid-Poste (La Poste Tunisienne)", "Aramex", "DHL Express", "First Delivery", "Intigo", "Navex", "Jax Delivery", "Livraison Chicora"];

export const statusLabel = (s: string) => t(`status.${s}` as Key);
/** On a phone the step bar scrolls sideways: bring the current step into view. */
export function showCurrentStep(root: ParentNode) {
  root.querySelectorAll<HTMLElement>(".stepper").forEach((bar) => {
    const cur = bar.querySelector<HTMLElement>("li.current") ?? bar.querySelector<HTMLElement>("li.done:last-of-type");
    if (cur && bar.scrollWidth > bar.clientWidth) {
      const ltr = document.documentElement.dir !== "rtl";
      const x = cur.offsetLeft - (bar.clientWidth - cur.offsetWidth) / 2;
      bar.scrollLeft = ltr ? x : -(bar.scrollWidth - x - bar.clientWidth);
    }
  });
}

export const statusBadge = (s: string): SafeHtml => html`<span class="status-badge st-${s}">${statusLabel(s)}</span>`;

function itemVisual(it: OrderItem): SafeHtml {
  return it.image_url
    ? html`<img src="${it.image_url}" alt="" loading="lazy" referrerpolicy="no-referrer" />`
    : html`<div class="product-illu">${garment(it.illustration || "other", it.palette || "sand", "")}</div>`;
}

// ---------------------------------------------------------------- list
export async function ordersAdminPage(ctx: Ctx) {
  const main = await adminShell(ctx.view, "/admin/orders");
  if (!main) return;
  const q = ctx.query.get("q") || "";
  // a search looks through every status; otherwise start with the orders to process
  const status = ctx.query.get("status") ?? (q ? "" : "to_process");
  const qs = new URLSearchParams({ status, q }).toString();
  const { orders, counts } = await api.get<{ orders: Order[]; counts: Record<string, number> }>(`/admin/orders?${qs}`);
  const toProcess = counts.pending + counts.confirmed + counts.preparing;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const link = (st: string, query = q) => `#/admin/orders?${new URLSearchParams({ status: st, ...(query ? { q: query } : {}) })}`;

  mount(
    main,
    html`${boHead(t("bo.orders"))}
    <form class="search orders-search" id="osearch" role="search">
      ${icon("search")}<input name="q" type="search" value="${q}" placeholder="${t("orders.search")}" aria-label="${t("orders.search")}" maxlength="60" />
    </form>
    <div class="status-filters" role="group" aria-label="${t("bo.status")}">
      ${FILTERS.map((f) => {
        const n = f === "to_process" ? toProcess : f === "" ? total : counts[f] ?? 0;
        const label = f === "to_process" ? t("orders.to_process") : f === "" ? t("orders.all") : statusLabel(f);
        return html`<a class="chip ${f === status ? "on" : ""}" href="${link(f)}" aria-pressed="${f === status}">${label} <b>${n}</b></a>`;
      })}
    </div>
    <p class="muted">${t("orders.count", { n: orders.length })}</p>
    ${orders.length
      ? html`<ul class="order-list">${orders.map(
          (o) => html`<li><a class="order-card glass" href="#/admin/orders/${o.id}">
            <div class="oc-top"><b class="mono">${o.number}</b>${statusBadge(o.status)}</div>
            <div class="oc-main">
              <span class="oc-name">${o.customer.name}</span>
              <span class="muted" dir="ltr">${o.customer.phone}</span>
              <span class="muted">${o.customer.city} · ${o.customer.address}</span>
            </div>
            <div class="oc-bottom">
              <span class="muted">${date(o.created_at)} · ${o.items.reduce((n, it) => n + it.qty, 0)} ${t("orders.items").toLowerCase()}</span>
              <b>${money(o.total)}</b>
            </div>
            <span class="oc-open">${t("orders.open")} ${icon("arrow", "flip-rtl")}</span>
          </a></li>`,
        )}</ul>`
      : html`<p class="empty glass">${t("orders.none")}</p>`}`,
  );
  $<HTMLFormElement>("#osearch", main)!.onsubmit = (e) => {
    e.preventDefault();
    const v = String(new FormData(e.target as HTMLFormElement).get("q") || "").trim();
    navigate(link(v ? "" : status, v).slice(1)); // a search looks through every status
  };
}

// ---------------------------------------------------------------- detail
export async function orderDetailPage(ctx: Ctx) {
  const main = await adminShell(ctx.view, "/admin/orders");
  if (!main) return;
  let o: Order;
  try {
    o = (await api.get<{ order: Order }>(`/admin/orders/${encodeURIComponent(ctx.params.id)}`)).order;
  } catch (e) {
    mount(main, html`<p class="empty glass">${tErr((e as ApiError).code)}</p>`);
    return;
  }
  const cancelled = o.status === "cancelled";
  const step = FLOW.indexOf(o.status);
  const phoneDigits = o.customer.phone.replace(/\D/g, "");
  const wa = phoneDigits.length === 8 ? "216" + phoneDigits : phoneDigits; // Tunisian numbers without country code

  mount(
    main,
    html`<a class="link back no-print" href="#/admin/orders">${icon("back", "flip-rtl")} ${t("orders.back")}</a>
    <div class="bo-head order-head">
      <div><h1 class="mono">${o.number}</h1><p class="muted">${t("orders.placed")} ${date(o.created_at)}</p></div>
      <div class="bo-actions">${statusBadge(o.status)}
        <button class="btn sm ghost no-print" id="oprint">${icon("receipt")} ${t("orders.print")}</button></div>
    </div>

    ${cancelled
      ? html`<p class="note glass">${icon("alert")} ${t("orders.closed")}</p>`
      : html`<ol class="stepper" aria-label="${t("orders.progress")}">${FLOW.map(
          (s, i) => html`<li class="${i < step ? "done" : i === step ? "current" : ""}" ${i === step ? html`aria-current="step"` : ""}>
            <span class="dot-step">${i < step ? icon("check") : i + 1}</span><span>${statusLabel(s)}</span></li>`,
        )}</ol>`}

    <div class="order-grid">
      <section class="glass card-pad">
        <h2>${icon("user")} ${t("orders.customer")}</h2>
        <p class="big">${o.customer.name}</p>
        <p dir="ltr" class="mono">${o.customer.phone}</p>
        <div class="row-btns no-print">
          <a class="btn sm" href="tel:${o.customer.phone.replace(/\s/g, "")}">${icon("phone")} ${t("orders.call")}</a>
          <a class="btn sm" href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">${icon("chat")} ${t("orders.whatsapp")}</a>
        </div>
        <h2>${icon("truck")} ${t("orders.delivery")}</h2>
        <dl class="kv">
          <dt>${t("orders.address")}</dt><dd>${o.customer.address}</dd>
          <dt>${t("orders.city")}</dt><dd>${o.customer.city}</dd>
          ${o.customer_note ? html`<dt>${t("orders.customer_note")}</dt><dd class="customer-note">${o.customer_note}</dd>` : ""}
          <dt>${t("orders.payment")}</dt><dd>${t("orders.cod")}</dd>
          ${o.carrier ? html`<dt>${t("orders.carrier")}</dt><dd>${o.carrier}</dd>` : ""}
          ${o.tracking_number ? html`<dt>${t("orders.tracking_number")}</dt><dd class="mono">${o.tracking_number}</dd>` : ""}
        </dl>
      </section>

      <section class="glass card-pad">
        <h2>${icon("bag")} ${t("orders.items")}</h2>
        <ul class="order-items">${o.items.map(
          (it) => html`<li>
            <span class="oi-visual">${itemVisual(it)}</span>
            <span class="oi-name"><b>${loc(it, "name")}</b>
              <small class="muted">${[it.brand, it.size ? `${t("product.size")} ${it.size}` : ""].filter(Boolean).join(" · ")}</small>
              <small class="muted">${it.qty} × ${money(it.unit_price)}</small></span>
            <b class="num">${money(it.qty * it.unit_price)}</b>
          </li>`,
        )}</ul>
        <div class="total"><span>${t("orders.total")}</span><b>${money(o.total)}</b></div>
      </section>

      <section class="glass card-pad no-print">
        <h2>${icon("edit")} ${t("orders.update")}</h2>
        <form id="oform" class="order-form" novalidate>
          <label>${t("orders.new_status")}
            <select name="status" ${cancelled ? html`disabled` : ""}>
              ${[...FLOW, "cancelled" as OrderStatus].map((s) => html`<option value="${s}" ${s === o.status ? html`selected` : ""}>${statusLabel(s)}</option>`)}
            </select></label>
          <label>${t("orders.carrier")}<input name="carrier" id="ocarrier" maxlength="60" value="${o.carrier}" /></label>
          <label>${t("orders.tracking_number")}<input name="tracking_number" maxlength="60" value="${o.tracking_number}" dir="ltr" />
            <span class="hint">${t("orders.tracking_hint")}</span></label>
          <label>${t("orders.internal_note")}<textarea name="internal_note" rows="3" maxlength="1000">${o.internal_note}</textarea></label>
          <p class="form-error" role="alert"></p>
          <button class="btn primary" type="submit">${icon("check")} ${t("bo.save")}</button>
        </form>
      </section>

      <section class="glass card-pad">
        <h2>${icon("receipt")} ${t("orders.history")}</h2>
        <ol class="timeline">${[...o.history].reverse().map(
          (h) => html`<li><span class="tl-dot st-${h.status}"></span>
            <div><b>${statusLabel(h.status)}</b><small class="muted">${date(h.at)} · ${h.by ? t("orders.by", { name: h.by }) : t("orders.by_customer")}</small></div></li>`,
        )}</ol>
      </section>
    </div>`,
  );

  showCurrentStep(main);
  $("#oprint", main)!.onclick = () => window.print();
  const form = $<HTMLFormElement>("#oform", main)!;
  attachCombobox($<HTMLInputElement>("#ocarrier", main)!, CARRIERS);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    if (cancelled) delete body.status;
    if (body.status === "cancelled" && o.status !== "cancelled" && !confirm(t("orders.cancel_confirm"))) return;
    try {
      await api.patch(`/admin/orders/${o.id}`, body);
      toast(t("orders.saved"));
      orderDetailPage(ctx);
    } catch (err) {
      $(".form-error", form)!.textContent = tErr((err as ApiError).code);
    }
  };
}
