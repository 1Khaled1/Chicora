import { api, ApiError, type Product } from "../../api";
import { loc, money, t, tErr } from "../../i18n";
import { $, $$, html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { getCart, saveCart } from "../../state";
import { icon } from "../../ui/icons";
import { toast } from "../../ui/toast";
import { visual } from "./common";

export async function cartPage(ctx: Ctx) {
  const { view } = ctx;
  const lines = getCart();
  if (!lines.length) {
    mount(view, html`<div class="page-head"><h1>${t("cart.title")}</h1></div>
      <div class="empty glass">${icon("bag")}<p>${t("cart.empty")}</p><a class="btn primary" href="#/shop">${t("nav.shop")}</a></div>`);
    return;
  }

  // Fetch fresh product data; drop lines whose product disappeared.
  const products = new Map<string, Product>();
  await Promise.all(
    [...new Set(lines.map((l) => l.product_id))].map(async (id) => {
      try {
        products.set(id, (await api.get<{ product: Product }>(`/products/${id}`)).product);
      } catch {
        /* removed product */
      }
    }),
  );
  const valid = lines.filter((l) => products.has(l.product_id));
  if (valid.length !== lines.length) saveCart(valid);
  const total = valid.reduce((s, l) => s + products.get(l.product_id)!.price * l.qty, 0);

  mount(
    view,
    html`<div class="page-head"><h1>${t("cart.title")}</h1></div>
    <div class="cart-layout">
      <ul class="cart-lines">
        ${valid.map((l, i) => {
          const p = products.get(l.product_id)!;
          return html`<li class="cart-line glass">
            <a href="#/product/${p.id}" class="cl-visual">${visual(p)}</a>
            <div class="cl-info"><b>${loc(p, "name")}</b><span class="muted">${l.size ? `${t("product.size")} ${l.size}` : ""}</span><span>${money(p.price)}</span></div>
            <div class="qty" role="group" aria-label="${t("cart.qty")}">
              <button class="icon-btn sm" data-dec="${i}" aria-label="−">${icon("minus")}</button>
              <span>${l.qty}</span>
              <button class="icon-btn sm" data-inc="${i}" aria-label="+" ${l.qty >= Math.min(p.stock, 10) ? html`disabled` : ""}>${icon("plus")}</button>
            </div>
            <button class="icon-btn sm" data-rm="${i}" aria-label="${t("cart.remove")}">${icon("trash")}</button>
          </li>`;
        })}
      </ul>
      <form class="checkout glass glass-strong" id="checkout" novalidate>
        <h2>${t("cart.delivery")}</h2>
        <label>${t("cart.name")}<input name="name" required maxlength="80" autocomplete="name" /></label>
        <label>${t("cart.phone")}<input name="phone" required type="tel" maxlength="20" autocomplete="tel" placeholder="+216 …" dir="ltr" /></label>
        <label>${t("cart.city")}<input name="city" required maxlength="60" autocomplete="address-level2" /></label>
        <label>${t("cart.address")}<textarea name="address" required maxlength="200" rows="2" autocomplete="street-address"></textarea></label>
        <label>${t("cart.note")}<textarea name="note" maxlength="300" rows="2"></textarea></label>
        <div class="total"><span>${t("cart.total")}</span><b>${money(total)}</b></div>
        <p class="form-error" role="alert"></p>
        <button class="btn primary wide" type="submit">${icon("check")} ${t("cart.confirm")}</button>
      </form>
    </div>`,
  );

  const update = (fn: (ls: typeof valid) => void) => {
    fn(valid);
    saveCart(valid.filter((l) => l.qty > 0));
    cartPage(ctx);
  };
  $$<HTMLButtonElement>("[data-inc]", view).forEach((b) => (b.onclick = () => update((ls) => ls[+b.dataset.inc!].qty++)));
  $$<HTMLButtonElement>("[data-dec]", view).forEach((b) => (b.onclick = () => update((ls) => ls[+b.dataset.dec!].qty--)));
  $$<HTMLButtonElement>("[data-rm]", view).forEach((b) => (b.onclick = () => update((ls) => (ls[+b.dataset.rm!].qty = 0))));

  const form = $<HTMLFormElement>("#checkout", view)!;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const btn = form.querySelector("button[type=submit]") as HTMLButtonElement;
    btn.disabled = true;
    try {
      const { order } = await api.post<{ order: { number: string } }>("/orders", {
        customer: Object.fromEntries(fd.entries()),
        items: valid.map((l) => ({ product_id: l.product_id, size: l.size, qty: l.qty })),
      });
      saveCart([]);
      // remembered on this phone so "Suivre ma commande" is pre-filled
      localStorage.setItem("chicora.lastOrder", JSON.stringify({ number: order.number, phone: String(fd.get("phone") || "") }));
      mount(view, html`<div class="empty glass success">${icon("check")}<p>${t("cart.success", { n: order.number })}</p>
        <p>${t("cart.success_number")} : <b class="mono order-number">${order.number}</b></p>
        <p class="muted">${t("cart.success_keep")}</p>
        <div class="row-btns"><a class="btn primary" href="#/suivi?n=${order.number}">${icon("truck")} ${t("track.link")}</a>
        <a class="btn" href="#/shop">${t("nav.shop")}</a></div></div>`);
    } catch (err) {
      $(".form-error", form)!.textContent = tErr((err as ApiError).code);
      toast(tErr((err as ApiError).code), "error");
      btn.disabled = false;
    }
  };
}
