import { api, ApiError, type Order } from "../../api";
import { date, loc, money, t, tErr } from "../../i18n";
import type { Key } from "../../i18n/fr";
import { $$, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { toast } from "../../ui/toast";
import { adminShell, boHead } from "./shell";

const STATUSES = ["pending", "confirmed", "shipped", "delivered", "cancelled"];

export async function ordersAdminPage(ctx: Ctx) {
  const main = await adminShell(ctx.view, "/admin/orders");
  if (!main) return;
  const { orders } = await api.get<{ orders: Order[] }>("/admin/orders");
  mount(
    main,
    html`${boHead(t("bo.orders"))}
    ${orders.length
      ? html`<div class="table-wrap glass" tabindex="0" role="region" aria-label="${t("bo.orders")}">
        <table class="table">
          <thead><tr><th scope="col">${t("bo.order")}</th><th scope="col">${t("bo.customer")}</th><th scope="col">${t("bo.items")}</th>
            <th scope="col">${t("cart.total")}</th><th scope="col">${t("bo.date")}</th><th scope="col">${t("bo.status")}</th></tr></thead>
          <tbody>${orders.map(
            (o) => html`<tr>
              <th scope="row" class="mono">${o.number}</th>
              <td>${o.customer.name}<small dir="ltr">${o.customer.phone}</small><small>${o.customer.city} — ${o.customer.address}</small></td>
              <td>${o.items.map((it) => html`<small>${it.qty} × ${loc(it, "name")}${it.size ? ` (${it.size})` : ""}</small>`)}</td>
              <td class="num">${money(o.total)}</td>
              <td><small>${date(o.created_at)}</small></td>
              <td><select data-order="${o.id}" aria-label="${t("bo.status")}" class="status-${o.status}">
                ${STATUSES.map((s) => html`<option value="${s}" ${s === o.status ? html`selected` : ""}>${t(`status.${s}` as Key)}</option>`)}
              </select></td>
            </tr>`,
          )}</tbody>
        </table></div>`
      : html`<p class="empty glass">${t("bo.no_orders")}</p>`}`,
  );
  $$<HTMLSelectElement>("[data-order]", main).forEach(
    (s) =>
      (s.onchange = async () => {
        try {
          await api.patch(`/admin/orders/${s.dataset.order}`, { status: s.value });
          s.className = `status-${s.value}`;
          toast(t("bo.saved"));
        } catch (e) {
          toast(tErr((e as ApiError).code), "error");
        }
      }),
  );
}
