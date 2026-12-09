import { api, type Product } from "../../api";
import { t, tErr } from "../../i18n";
import type { Key } from "../../i18n/fr";
import { $, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { icon } from "../../ui/icons";
import { CATS_BY_DEPT, DEPTS, isDept, NEW_ONLY } from "../../catalog-meta";
import { productCard } from "./common";

export async function catalogPage({ view, query }: Ctx) {
  const dq = query.get("department");
  const department = isDept(dq) ? dq : "";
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
        <h1>${department ? t(`dept.${department}` as Key) : condition ? t(`cond.${condition}` as Key) : t("shop.title")}</h1>
        <p class="muted" id="count"></p>
      </div>
      <div class="filters glass">
        <div class="seg" role="group" aria-label="${t("shop.department")}">
          ${["", ...DEPTS].map(
            (d) => html`<a class="seg-btn ${d === department ? "on" : ""}" href="${link({ department: d, category: "" })}" aria-pressed="${d === department}">
              ${d ? t(`dept.${d}` as Key) : t("shop.all")}</a>`,
          )}
        </div>
        <div class="seg" role="group" aria-label="${t("bo.condition")}" ${department && NEW_ONLY.includes(department) ? html`hidden` : ""}>
          ${["", "new", "used"].map(
            (c) => html`<a class="seg-btn ${c === condition ? "on" : ""}" href="${link({ condition: c })}" aria-pressed="${c === condition}">
              ${c ? t((c === "used" && department === "appliances" ? "cond.used_appliance" : `cond.${c}`) as Key) : t("shop.all")}</a>`,
          )}
        </div>
        <div class="chips" role="group" aria-label="${t("shop.category")}">
          ${(department ? CATS_BY_DEPT[department] : []).map(
            (c) => html`<a class="chip ${c === category ? "on" : ""}" href="${link({ category: c === category ? "" : c })}" aria-pressed="${c === category}">${t(`cat.${c}` as Key)}</a>`,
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
