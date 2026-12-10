import { api, type Product } from "../../api";
import { usedLabel } from "../../catalog-meta";
import { loc, t, tErr } from "../../i18n";
import type { Key } from "../../i18n/fr";
import { $, $$, html, mount, type SafeHtml } from "../../lib/html";
import type { Ctx } from "../../router";
import { deptOf, depts } from "../../state";
import { icon } from "../../ui/icons";
import { productCard } from "./common";

const SORTS = ["new", "price_asc", "price_desc"] as const;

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
  // how many filters are on, shown as a badge on the phone "Filtres" button
  const active = [department, condition, category, q, sort !== "new" ? sort : ""].filter(Boolean).length;

  mount(
    view,
    html`<div class="page-head">
        <div class="page-title">
          <h1>${dept ? loc(dept, "name") : condition ? t(`cond.${condition}` as Key) : t("shop.title")}</h1>
          <p class="muted" id="count"></p>
        </div>
        <button type="button" class="btn filters-btn" id="fopen" aria-haspopup="dialog" aria-controls="fsheet">
          ${icon("sliders")} ${t("shop.filters")}${active ? html`<span class="badge-inline" aria-label="${active}">${active}</span>` : ""}
        </button>
      </div>

      <!-- computers: the filters stay visible in a bar -->
      <div class="filters filters-inline glass">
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
            ${SORTS.map((s) => html`<option value="${s}" ${s === sort ? html`selected` : ""}>${t(`shop.sort_${s}`)}</option>`)}
          </select>
        </label>
      </div>

      <!-- phones: one "Filtres" button at the top opens this panel -->
      <dialog class="sheet" id="fsheet" aria-labelledby="fsheet-title">
        <form id="fform" class="sheet-form" novalidate>
          <div class="sheet-head">
            <h2 id="fsheet-title">${icon("sliders")} ${t("shop.filters")}</h2>
            <button type="button" class="icon-btn" id="fclose" aria-label="${t("nav.close")}">${icon("close")}</button>
          </div>
          <div class="sheet-body">
            <label class="search sheet-search">${icon("search")}
              <input name="q" type="search" value="${q}" placeholder="${t("shop.search")}" aria-label="${t("shop.search")}" maxlength="60" /></label>
            <fieldset class="opts"><legend>${t("shop.department")}</legend>
              ${opt("department", "", t("shop.all"), !department)}
              ${depts().map((d) => opt("department", d.key, loc(d, "name"), d.key === department))}
            </fieldset>
            <div id="fdept-parts"></div>
            <fieldset class="opts"><legend>${t("shop.sort")}</legend>
              ${SORTS.map((s) => opt("sort", s, t(`shop.sort_${s}`), s === sort))}
            </fieldset>
          </div>
          <div class="sheet-foot">
            <button type="button" class="btn ghost" id="fclear">${t("shop.clear")}</button>
            <button type="submit" class="btn primary">${icon("check")} ${t("shop.apply")}</button>
          </div>
        </form>
      </dialog>

      <div class="grid products" id="results" aria-live="polite"><div class="loader" aria-hidden="true"></div></div>`,
  );

  // ---- computer bar ----
  $<HTMLFormElement>("#search", view)!.onsubmit = (e) => {
    e.preventDefault();
    location.hash = link({ q: String(new FormData(e.target as HTMLFormElement).get("q") || "").trim() });
  };
  $<HTMLSelectElement>("#sort", view)!.onchange = (e) => (location.hash = link({ sort: (e.target as HTMLSelectElement).value }));

  // ---- phone panel ----
  const sheet = $<HTMLDialogElement>("#fsheet", view)!;
  const form = $<HTMLFormElement>("#fform", view)!;
  const parts = $("#fdept-parts", view)!;
  // condition + categories depend on the department chosen in the panel
  const renderParts = (deptKey: string, cond: string, cat: string) => {
    const d = deptOf(deptKey);
    mount(
      parts,
      html`${d?.new_only
        ? ""
        : html`<fieldset class="opts"><legend>${t("bo.condition")}</legend>
            ${opt("condition", "", t("shop.all"), !cond)}
            ${opt("condition", "new", t("cond.new"), cond === "new")}
            ${opt("condition", "used", usedLabel(d), cond === "used")}
          </fieldset>`}
      ${d?.categories.length
        ? html`<fieldset class="opts"><legend>${t("shop.category")}</legend>
            ${opt("category", "", t("shop.all"), !cat)}
            ${d.categories.map((c) => opt("category", c.key, loc(c, "name"), c.key === cat))}
          </fieldset>`
        : ""}`,
    );
  };
  renderParts(department, condition, category);
  form.addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement;
    if (el.name === "department") {
      const cond = String(new FormData(form).get("condition") || "");
      renderParts(el.value, cond, ""); // categories belong to a department: reset
    }
  });
  $("#fopen", view)!.onclick = () => sheet.showModal();
  $("#fclose", view)!.onclick = () => sheet.close();
  sheet.addEventListener("click", (e) => {
    if (e.target === sheet) sheet.close(); // tap outside the panel
  });
  $("#fclear", view)!.onclick = () => {
    sheet.close();
    location.hash = "#/shop";
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const p = new URLSearchParams();
    for (const k of ["department", "condition", "category", "sort", "q"]) {
      const v = String(fd.get(k) || "").trim();
      if (v && !(k === "sort" && v === "new")) p.set(k, v);
    }
    sheet.close();
    const s = p.toString();
    location.hash = `#/shop${s ? "?" + s : ""}`;
  };

  // computer bar with many departments: keep the selected one in view
  $$<HTMLElement>(".filters-inline .seg", view).forEach((seg) => {
    const on = seg.querySelector<HTMLElement>(".seg-btn.on");
    if (on && seg.scrollWidth > seg.clientWidth) {
      const ltr = document.documentElement.dir !== "rtl";
      seg.scrollLeft = ltr ? on.offsetLeft - 8 : -(seg.scrollWidth - on.offsetLeft - on.offsetWidth - 8);
    }
  });

  // ---- results ----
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

/** One choice in the phone panel: a radio styled as a tappable chip. */
function opt(name: string, value: string, label: string, checked: boolean): SafeHtml {
  return html`<label class="opt"><input type="radio" name="${name}" value="${value}" ${checked ? html`checked` : ""} /><span>${label}</span></label>`;
}
