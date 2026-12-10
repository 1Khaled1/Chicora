import { api, type Product } from "../../api";
import { loc, t, tErr } from "../../i18n";
import { $, $$, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { addToCart } from "../../state";
import { icon } from "../../ui/icons";
import { toast } from "../../ui/toast";
import { conditionBadge, priceBlock, visual } from "./common";

export async function productPage({ view, params }: Ctx) {
  let p: Product;
  try {
    p = (await api.get<{ product: Product }>(`/products/${encodeURIComponent(params.id)}`)).product;
  } catch (e) {
    mount(view, html`<p class="empty glass">${tErr((e as { code: string }).code)}</p>`);
    return;
  }
  let size = p.sizes.length === 1 ? p.sizes[0] : "";
  const out = p.stock <= 0;

  mount(
    view,
    html`<a class="link back" href="#/shop?department=${p.department}">${icon("back", "flip-rtl")} ${t("product.back")}</a>
    <article class="product-detail">
      <div class="pd-visual glass">
        <div id="pd-main">${visual(p, "large")}</div>
        ${p.images.length > 1
          ? html`<div class="pd-thumbs" role="group" aria-label="${t("product.photos")}">${p.images.map(
              (src, i) => html`<button type="button" class="pd-thumb ${i === 0 ? "on" : ""}" data-src="${src}" aria-pressed="${i === 0}" aria-label="${t("product.photo_n", { n: i + 1 })}"><img src="${src}" alt="" loading="lazy" referrerpolicy="no-referrer" /></button>`,
            )}</div>`
          : ""}
      </div>
      <div class="pd-info glass glass-strong">
        ${conditionBadge(p)}
        <h1>${loc(p, "name")}</h1>
        <p class="pd-meta">${t("product.brand")}: <b>${p.brand || "—"}</b> · ${loc(p, "category_label")} · ${loc(p, "kind_label")}</p>
        <div class="pd-price">${priceBlock(p)}</div>
        <p class="pd-desc">${loc(p, "description")}</p>
        ${p.warranty_months ? html`<p class="warranty">${icon("shield")} ${t("product.warranty", { n: p.warranty_months })}</p>` : ""}
        ${p.sizes.length
          ? html`<fieldset class="sizes"><legend>${t(p.illustration === "shoes" ? "product.shoe_size" : "product.size")}</legend>
              ${p.sizes.map((s) => html`<button type="button" class="size ${s === size ? "on" : ""}" aria-pressed="${s === size}" data-size="${s}">${s}</button>`)}
            </fieldset>`
          : ""}
        <p class="stock ${out ? "out" : ""}">${out ? t("product.out") : p.condition === "used" && p.stock === 1 ? t("product.only_one") : t("product.in_stock", { n: p.stock })}</p>
        <button class="btn primary wide" id="add" ${out ? html`disabled` : ""}>${icon("bag")} ${t("product.add")}</button>
      </div>
    </article>`,
  );

  $$<HTMLButtonElement>(".size", view).forEach((b) =>
    b.addEventListener("click", () => {
      size = b.dataset.size!;
      $$(".size", view).forEach((x) => {
        x.classList.toggle("on", x === b);
        x.setAttribute("aria-pressed", String(x === b));
      });
    }),
  );
  // gallery: a thumbnail swaps the main photo
  $$<HTMLButtonElement>(".pd-thumb", view).forEach((b) =>
    b.addEventListener("click", () => {
      const img = $<HTMLImageElement>("#pd-main img", view);
      if (img) img.src = b.dataset.src!;
      $$(".pd-thumb", view).forEach((x) => {
        x.classList.toggle("on", x === b);
        x.setAttribute("aria-pressed", String(x === b));
      });
    }),
  );
  $("#add", view)!.onclick = () => {
    if (p.sizes.length && !size) return toast(t("product.choose_size"), "error");
    addToCart(p.id, size, p.stock);
    toast(t("product.added"));
  };
}
