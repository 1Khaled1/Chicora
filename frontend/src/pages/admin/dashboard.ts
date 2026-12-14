import { api, type Order } from "../../api";
import { date, loc, money, t } from "../../i18n";
import { html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { adminDepts, currentUser } from "../../state";
import { icon } from "../../ui/icons";
import { statusBadge } from "./orders";
import { adminShell, boHead } from "./shell";

interface Stats {
  products: number;
  products_used: number;
  departments: Record<string, number>;
  low_stock: number;
  orders_pending: number;
  revenue: number;
}

export async function dashboardPage({ view }: Ctx) {
  const main = await adminShell(view, "/admin");
  if (!main) return;
  const [s, { orders }] = await Promise.all([
    api.get<Stats>("/admin/stats"),
    api.get<{ orders: Order[] }>("/admin/orders?status=to_process"),
  ]);
  // every tile opens the page it counts
  const tiles: [string, string, string, string][] = [
    ["receipt", t("orders.latest"), String(s.orders_pending), "#/admin/orders?status=to_process"],
    ["sparkle", t("bo.stat_revenue"), money(s.revenue), "#/admin/orders?status="],
    ...adminDepts().map((d) => [d.icon, loc(d, "name"), String(s.departments[d.key] ?? 0), `#/admin/dept/${d.key}`] as [string, string, string, string]),
    ["alert", t("bo.stat_low_stock"), String(s.low_stock), adminDepts()[0] ? `#/admin/dept/${adminDepts()[0].key}` : "#/admin"],
  ];
  mount(
    main,
    html`${boHead(t("bo.hello", { name: currentUser()!.name }))}
    <div class="stats">
      ${tiles.map(
        ([ic, label, value, href], i) => html`<a class="stat glass ${i === 0 ? "stat-main" : ""}" href="${href}" style="--i:${i}">
          <span class="stat-ic">${icon(ic)}</span><span class="stat-label">${label}</span><b class="stat-value">${value}</b>
        </a>`,
      )}
    </div>

    <section class="glass card-pad">
      <div class="section-head"><h2>${icon("receipt")} ${t("orders.latest")}</h2>
        <a class="link" href="#/admin/orders?status=">${t("orders.see_all")} ${icon("arrow", "flip-rtl")}</a></div>
      ${orders.length
        ? html`<ul class="mini-orders">${orders.slice(0, 6).map(
            (o) => html`<li><a href="#/admin/orders/${o.id}">
              <b class="mono">${o.number}</b>
              <span>${o.customer.name} · ${o.customer.city}</span>
              <span class="muted">${date(o.created_at)}</span>
              ${statusBadge(o.status)}
              <b>${money(o.total)}</b>
            </a></li>`,
          )}</ul>`
        : html`<p class="muted">${t("orders.none")}</p>`}
    </section>
    <p class="note glass">${icon("alert")} ${t("bo.storage_note")}</p>`,
  );
}
