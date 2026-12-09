import { api, ApiError, type Brand, type ProductType } from "../../api";
import { ILLUSTRATIONS } from "../../catalog-meta";
import { adminDepts } from "../../state";
import { loc, t, tErr } from "../../i18n";
import { $, $$, html, mount } from "../../lib/html";
import { navigate, type Ctx } from "../../router";
import { garment } from "../../ui/garment";
import { icon } from "../../ui/icons";
import { toast } from "../../ui/toast";
import { adminShell, boHead } from "./shell";

/** Backoffice page to manage product types and brand suggestions, per department. */
export async function taxonomyPage(ctx: Ctx) {
  const main = await adminShell(ctx.view, "/admin/catalog");
  if (!main) return;
  const all = adminDepts();
  const d = all.find((x) => x.key === ctx.query.get("department")) ?? all[0];
  const dept = d.key;
  const [{ types: allTypes }, { brands }] = await Promise.all([
    api.get<{ types: ProductType[] }>(`/types`),
    api.get<{ brands: Brand[] }>(`/admin/brands?department=${encodeURIComponent(dept)}`),
  ]);
  const types = allTypes.filter((ty) => ty.department === dept);
  const builtinName = (k: string) => {
    const b = allTypes.find((ty) => ty.builtin && ty.key === k);
    return b ? loc(b, "name") : k;
  };

  mount(
    main,
    html`${boHead(t("bo.taxonomy"))}
    <div class="seg" role="group" aria-label="${t("shop.department")}">
      ${all.map(
        (x) => html`<a class="seg-btn ${x.key === dept ? "on" : ""}" href="#/admin/catalog?department=${x.key}" aria-pressed="${x.key === dept}">${loc(x, "name")}</a>`,
      )}
    </div>

    <section class="glass card-pad">
      <h2>${t("bo.types")}</h2>
      <p class="hint">${t("bo.types_hint")}</p>
      <form class="type-form" id="tform" novalidate>
        <label>${t("bo.type_name_fr")}<input name="name_fr" required maxlength="60" /></label>
        <label>${t("bo.type_name_ar")}<input name="name_ar" required maxlength="60" dir="rtl" /></label>
        <label>${t("bo.illustration")}<select name="illustration">
          ${ILLUSTRATIONS.map((k) => html`<option value="${k}">${builtinName(k)}</option>`)}</select></label>
        <button class="btn primary" type="submit">${icon("plus")} ${t("bo.create")}</button>
      </form>
      <p class="form-error" id="terr" role="alert"></p>
      <ul class="type-list">
        ${types.map(
          (ty) => html`<li class="type-item">
            <span class="type-illu">${garment(ty.illustration, d.palette, "")}</span>
            <span class="type-names"><b>${ty.name_fr}</b><span dir="rtl">${ty.name_ar}</span>
              <span class="type-meta">${ty.builtin ? html`<span class="pill">${t("bo.builtin")}</span>` : ""}
                <small class="muted">${t("bo.products_count", { n: ty.products ?? 0 })}</small></span></span>
            <button class="icon-btn sm danger" data-del-type="${ty.key}" data-name="${ty.name_fr}" aria-label="${t("bo.delete")} ${ty.name_fr}"
              ${ty.products ? html`disabled` : ""}>${icon("trash")}</button>
          </li>`,
        )}
      </ul>
    </section>

    <section class="glass card-pad">
      <h2>${t("bo.brands")} <span class="pill">${brands.length}</span></h2>
      <p class="hint">${t("bo.brands_hint")}</p>
      <form class="brand-form" id="bform" novalidate>
        <input name="name" required maxlength="60" placeholder="${t("bo.brand_placeholder")}" aria-label="${t("bo.brand_placeholder")}" />
        <button class="btn primary" type="submit">${icon("plus")} ${t("bo.add_brand")}</button>
      </form>
      <p class="form-error" id="berr" role="alert"></p>
      <ul class="brand-list">
        ${brands.map(
          (b) => html`<li class="brand-chip">${b.name}<button class="chip-x" data-del-brand="${b.id}" data-name="${b.name}" aria-label="${t("bo.delete")} ${b.name}">${icon("close")}</button></li>`,
        )}
      </ul>
    </section>`,
  );

  const reload = () => navigate(`/admin/catalog?department=${dept}`);
  const tform = $<HTMLFormElement>("#tform", main)!;
  tform.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/types", { department: dept, ...Object.fromEntries(new FormData(tform).entries()) });
      toast(t("bo.type_created"));
      reload();
    } catch (err) {
      $("#terr", main)!.textContent = tErr((err as ApiError).code);
    }
  };
  const bform = $<HTMLFormElement>("#bform", main)!;
  bform.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/brands", { department: dept, name: new FormData(bform).get("name") });
      toast(t("bo.brand_added"));
      reload();
    } catch (err) {
      $("#berr", main)!.textContent = tErr((err as ApiError).code);
    }
  };
  $$<HTMLButtonElement>("[data-del-type]", main).forEach(
    (b) =>
      (b.onclick = async () => {
        if (!confirm(t("bo.confirm_delete_type", { name: b.dataset.name! }))) return;
        try {
          await api.del(`/admin/types/${b.dataset.delType}`);
          toast(t("bo.deleted"));
          reload();
        } catch (err) {
          toast(tErr((err as ApiError).code), "error");
        }
      }),
  );
  $$<HTMLButtonElement>("[data-del-brand]", main).forEach(
    (b) =>
      (b.onclick = async () => {
        if (!confirm(t("bo.confirm_delete_brand", { name: b.dataset.name! }))) return;
        try {
          await api.del(`/admin/brands/${b.dataset.delBrand}`);
          reload();
        } catch (err) {
          toast(tErr((err as ApiError).code), "error");
        }
      }),
  );
}
