import { api } from "../../api";
import { loc, money, t } from "../../i18n";
import { html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { adminDepts, currentUser } from "../../state";
import { icon } from "../../ui/icons";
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
  const s = await api.get<Stats>("/admin/stats");
  const tiles: [string, string, string][] = [
    ["box", t("bo.stat_products"), String(s.products)],
    ...adminDepts().map((d) => [d.icon, loc(d, "name"), String(s.departments[d.key] ?? 0)] as [string, string, string]),
    ["recycle", t("bo.stat_used"), String(s.products_used)],
    ["receipt", t("bo.stat_orders_pending"), String(s.orders_pending)],
    ["sparkle", t("bo.stat_revenue"), money(s.revenue)],
    ["alert", t("bo.stat_low_stock"), String(s.low_stock)],
  ];
  mount(
    main,
    html`${boHead(t("bo.hello", { name: currentUser()!.name }))}
    <div class="stats">
      ${tiles.map(
        ([ic, label, value], i) => html`<div class="stat glass" style="--i:${i}">
          <span class="stat-ic">${icon(ic)}</span><span class="stat-label">${label}</span><b class="stat-value">${value}</b>
        </div>`,
      )}
    </div>
    <p class="note glass">${icon("alert")} ${t("bo.storage_note")}</p>`,
  );
}
