import { api, type Product } from "../../api";
import { loc, t, tErr } from "../../i18n";
import type { Key } from "../../i18n/fr";
import { $, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { icon } from "../../ui/icons";
import { usedLabel } from "../../catalog-meta";
import { deptOf, depts } from "../../state";
import { productCard } from "./common";

export async function catalogPage({ view, query }: Ctx) {
  const dept = deptOf(query.get("department"));
  const department = dept?.key ?? "";
  const condition = query.get("condition") || "";
  const category = query.get("category") || "";
  const sort = query.get("sort") || "new";
  const q = query.get("q") || "";

  const link = (changes: Record<string, string>) => {
    const p = new URLSearchParams({ department, condition, category, sort, q, ...changes });
    [...p.keys()].forEach((k) => !p.get(k) && p.delete(k));
    const s = p.toString();
    return `#/shop${s ? "?" + s : ""}`;
  };

  mount(
    view,
    html`<div class="page-head">
        <h1>${dept ? loc(dept, "name") : condition ? t(`cond.${condition}` as Key) : t("shop.title")}</h1>
        <p class="muted" id="count"></p>
      </div>
      <div class="filters glass">
        <div class="seg" role="group" aria-label="${t("shop.department")}">
          <a class="seg-btn ${!department ? "on" : ""}" href="${link({ department: "", category: "" })}" aria-pressed="${!department}">${t("shop.all")}</a>
          ${depts().map(
            (d) => html`<a class="seg-btn ${d.key === department ? "on" : ""}" href="${link({ department: d.key, category: "" })}" aria-pressed="${d.key === department}">${loc(d, "name")}</a>`,
          )}
        </div>
        <div class="seg" role="group" aria-label="${t("bo.condition")}" ${dept?.new_only ? html`hidden` : ""}>
          ${["", "new", "used"].map(
            (c) => html`<a class="seg-btn ${c === condition ? "on" : ""}" href="${link({ condition: c })}" aria-pressed="${c === condition}">
              ${c === "used" ? usedLabel(dept) : c ? t(`cond.${c}` as Key) : t("shop.all")}</a>`,
          )}
        </div>
        <div class="chips" role="group" aria-label="${t("shop.category")}">
          ${(dept?.categories ?? []).map(
            (c) => html`<a class="chip ${c.key === category ? "on" : ""}" href="${link({ category: c.key === category ? "" : c.key })}" aria-pressed="${c.key === category}">${loc(c, "name")}</a>`,
          )}
        </div>
        <form class="search" id="search" role="search">
          ${icon("search")}
          <input name="q" type="search" value="${q}" placeholder="${t("shop.search")}" aria-label="${t("shop.search")}" maxlength="60" />
        </form>
        <label class="sort"><span class="sr-only">${t("shop.sort")}</span>
          <select id="sort" aria-label="${t("shop.sort")}">
            ${(["new", "price_asc", "price_desc"] as const).map(
              (s) => html`<option value="${s}" ${s === sort ? html`selected` : ""}>${t(`shop.sort_${s}`)}</option>`,
            )}
          </select>
        </label>
      </div>
      <div class="grid products" id="results" aria-live="polite"><div class="loader" aria-hidden="true"></div></div>`,
  );

  $<HTMLFormElement>("#search", view)!.onsubmit = (e) => {
    e.preventDefault();
    location.hash = link({ q: String(new FormData(e.target as HTMLFormElement).get("q") || "").trim() });
  };
  $<HTMLSelectElement>("#sort", view)!.onchange = (e) => (location.hash = link({ sort: (e.target as HTMLSelectElement).value }));

  // On a phone the switches scroll sideways: bring the selected button into view.
  view.querySelectorAll<HTMLElement>(".seg").forEach((seg) => {
    const on = seg.querySelector<HTMLElement>(".seg-btn.on");
    if (on && seg.scrollWidth > seg.clientWidth) {
      const ltr = document.documentElement.dir !== "rtl";
      seg.scrollLeft = ltr ? on.offsetLeft - 8 : -(seg.scrollWidth - on.offsetLeft - on.offsetWidth - 8);
    }
  });
  const results = $("#results", view)!;
  try {
    const qs = new URLSearchParams({ department, condition, category, sort, q }).toString();
    const { products } = await api.get<{ products: Product[] }>(`/products?${qs}`);
    $("#count", view)!.textContent = t("shop.results", { n: products.length });
    mount(
      results,
      products.length
        ? html`${products.map((p, i) => productCard(p, i))}`
        : html`<p class="empty glass">${t("shop.empty")}</p>`,
    );
  } catch (e) {
    mount(results, html`<p class="empty glass">${tErr((e as { code: string }).code)}</p>`);
  }
}
