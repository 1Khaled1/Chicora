import { api, type Product } from "../../api";
import { loc, t } from "../../i18n";
import { html, mount } from "../../lib/html";
import type { Ctx } from "../../router";
import { garment } from "../../ui/garment";
import { icon } from "../../ui/icons";
import { depts } from "../../state";
import { productCard } from "./common";

export async function homePage({ view }: Ctx) {
  let products: Product[] = [];
  try {
    products = (await api.get<{ products: Product[] }>("/products")).products.slice(0, 8);
  } catch {
    /* hero still renders */
  }
  mount(
    view,
    html`<section class="hero">
        <div class="hero-card">
          <span class="kicker">${icon("sparkle")} ${t("home.kicker")}</span>
          <h1>${t("home.title")}</h1>
          <p class="lead">${t("home.lead")}</p>
          <div class="hero-actions">
            <a class="btn primary" href="#/shop?condition=new">${t("home.cta_new")} ${icon("arrow", "flip-rtl")}</a>
            <a class="btn" href="#/shop?condition=used">${icon("recycle")} ${t("home.cta_used")}</a>
          </div>
        </div>
      </section>

      <section>
        <h2 class="section-title">${t("home.depts")}</h2>
        <div class="depts">
          ${depts().map(
            (d) => html`<a class="dept-card glass" href="#/shop?department=${d.key}">
              <div class="dept-text">
                <span class="why-ic">${icon(d.icon)}</span>
                <h3>${loc(d, "name")}</h3>
                <p>${loc(d, "description")}</p>
                <span class="link">${t("home.explore")} ${icon("arrow", "flip-rtl")}</span>
              </div>
              <div class="dept-illu">${garment(d.illustration, d.palette, "")}</div>
            </a>`,
          )}
        </div>
      </section>

      <section class="why">
        ${[
          ["hand", "home.why1_t", "home.why1_d"],
          ["truck", "home.why2_t", "home.why2_d"],
          ["leaf", "home.why3_t", "home.why3_d"],
        ].map(
          ([ic, tt, dd], i) => html`<div class="why-item glass" style="--i:${i}">
            <span class="why-ic">${icon(ic)}</span>
            <div><h3>${t(tt as "home.why1_t")}</h3><p>${t(dd as "home.why1_d")}</p></div>
          </div>`,
        )}
      </section>

      <section>
        <div class="section-head">
          <h2>${t("home.latest")}</h2>
          <a class="link" href="#/shop">${t("home.see_all")} ${icon("arrow", "flip-rtl")}</a>
        </div>
        <div class="grid products">${products.map((p, i) => productCard(p, i))}</div>
      </section>`,
  );
}
