import type { Product } from "../../api";
import { loc, money, t } from "../../i18n";
import type { Key } from "../../i18n/fr";
import { html, type SafeHtml } from "../../lib/html";
import { usedLabel } from "../../catalog-meta";
import { deptOf } from "../../state";
import { garment } from "../../ui/garment";

export function visual(p: Product, cls = ""): SafeHtml {
  const name = loc(p, "name");
  return p.image_url
    ? html`<img class="product-img ${cls}" src="${p.image_url}" alt="${name}" loading="lazy" referrerpolicy="no-referrer" />`
    : html`<div class="product-illu ${cls} pal-${p.palette}">${garment(p.illustration || p.kind, p.palette, name)}</div>`;
}

export function conditionBadge(p: Product): SafeHtml {
  return p.condition === "used"
    ? html`<span class="tag tag-used">${usedLabel(deptOf(p.department))}${p.grade ? html` · ${t(`grade.${p.grade}` as Key)}` : ""}</span>`
    : html`<span class="tag tag-new">${t("cond.new")}</span>`;
}

export function priceBlock(p: Product): SafeHtml {
  return html`<span class="price">${money(p.price)}</span>${
    p.old_price ? html` <s class="old-price" aria-label="${t("product.instead_of")} ${money(p.old_price)}">${money(p.old_price)}</s>` : ""
  }`;
}

export function productCard(p: Product, i = 0): SafeHtml {
  return html`<a class="product-card glass" href="#/product/${p.id}" style="--i:${i}">
    <div class="pc-visual">${visual(p)}${conditionBadge(p)}</div>
    <div class="pc-body">
      <span class="pc-brand">${p.brand}</span>
      <h3>${loc(p, "name")}</h3>
      <div class="pc-price">${priceBlock(p)}</div>
    </div>
  </a>`;
}
