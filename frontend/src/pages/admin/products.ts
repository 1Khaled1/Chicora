import { api, ApiError, type Brand, type Department, type Product, type ProductType } from "../../api";
import { loc, money, t, tErr } from "../../i18n";
import type { Key } from "../../i18n/fr";
import { $, $$, html, mount } from "../../lib/html";
import { prepareImage } from "../../lib/image";
import type { Ctx } from "../../router";
import { garment, PALETTES } from "../../ui/garment";
import { icon } from "../../ui/icons";
import { attachCombobox } from "../../ui/combobox";
import { toast } from "../../ui/toast";
import { CLOTHING_SIZES, ILLUSTRATIONS, SHOE_SIZES, SIZE_SYSTEMS, type SizeSystem, usedLabel } from "../../catalog-meta";
import { deptOf } from "../../state";
import { visual } from "../shop/common";
import { adminShell, boHead } from "./shell";

const GRADES = ["like_new", "very_good", "good"];

/** #/admin/dept/<key>: one backoffice section per department (Vêtements, Électroménager, …). */
export const deptAdminPage = (ctx: Ctx) => productsAdminPage(ctx, ctx.params.key);

async function productsAdminPage(ctx: Ctx, key: string) {
  const main = await adminShell(ctx.view, `/admin/dept/${key}`);
  if (!main) return;
  const dept = deptOf(key);
  if (!dept) {
    mount(main, html`<p class="empty glass">${t("err.not_found")}</p>`);
    return;
  }
  const { products } = await api.get<{ products: Product[] }>(`/admin/products?department=${encodeURIComponent(key)}`);

  mount(
    main,
    html`${boHead(loc(dept, "name"), html`<button class="btn primary" id="new">${icon("plus")} ${t("bo.new_product")}</button>`)}
    <div class="table-wrap glass" tabindex="0" role="region" aria-label="${loc(dept, "name")}">
      <table class="table">
        <thead><tr>
          <th scope="col"></th><th scope="col">${t("bo.name")}</th><th scope="col">${t("bo.condition")}</th>
          <th scope="col">${t("bo.price")}</th><th scope="col">${t("bo.stock")}</th><th scope="col">${t("bo.status")}</th><th scope="col"></th>
        </tr></thead>
        <tbody>
          ${products.map(
            (p) => html`<tr>
              <td class="thumb">${visual(p)}</td>
              <th scope="row">${loc(p, "name")}<small>${loc(p, "category_label")} · ${loc(p, "kind_label")} · ${p.brand}</small></th>
              <td>${p.condition === "used" ? usedLabel(dept) : t("cond.new")}${p.grade ? html`<small>${t(`grade.${p.grade}` as Key)}</small>` : ""}</td>
              <td class="num">${money(p.price)}</td>
              <td class="num ${p.stock <= 2 ? "warn" : ""}">${p.stock}</td>
              <td><span class="dot ${p.active ? "ok" : "off"}"></span>${p.active ? t("bo.visible") : t("bo.hidden")}</td>
              <td class="row-actions">
                <button class="icon-btn sm" data-edit="${p.id}" aria-label="${t("bo.edit")}">${icon("edit")}</button>
                <button class="icon-btn sm danger" data-del="${p.id}" aria-label="${t("bo.delete")}">${icon("trash")}</button>
              </td>
            </tr>`,
          )}
        </tbody>
      </table>
    </div>
    <dialog class="modal glass glass-strong" id="pdlg"></dialog>`,
  );

  $("#new", main)!.onclick = () => openForm(ctx, null, dept);
  $$<HTMLButtonElement>("[data-edit]", main).forEach(
    (b) => (b.onclick = () => openForm(ctx, products.find((p) => p.id === b.dataset.edit)!, dept)),
  );
  $$<HTMLButtonElement>("[data-del]", main).forEach(
    (b) =>
      (b.onclick = async () => {
        if (!confirm(t("bo.confirm_delete"))) return;
        try {
          await api.del(`/admin/products/${b.dataset.del}`);
          toast(t("bo.deleted"));
          productsAdminPage(ctx, key);
        } catch (e) {
          toast(tErr((e as ApiError).code), "error");
        }
      }),
  );
}

async function openForm(ctx: Ctx, p: Product | null, d: Department) {
  const dept = d.key;
  const CATS = d.categories.map((c) => c.key);
  const catName = (k: string) => {
    const c = d.categories.find((x) => x.key === k);
    return c ? loc(c, "name") : k;
  };
  // Types and brands are managed in the backoffice ("Types & marques").
  const [{ types: allTypes }, { brands }] = await Promise.all([
    api.get<{ types: ProductType[] }>(`/types`),
    api.get<{ brands: Brand[] }>(`/admin/brands?department=${encodeURIComponent(dept)}`),
  ]);
  const types = allTypes.filter((ty) => ty.department === dept);
  const typeName = (ty: ProductType) => loc(ty, "name");
  /** Drawings are labelled with the built-in type that introduced them (Robe, Lave-linge…). */
  const drawingName = (k: string) => {
    const b = allTypes.find((ty) => ty.builtin && ty.key === k);
    return b ? typeName(b) : k;
  };
  // the department's settings (Rayons & catégories) decide which fields the form shows
  const newOnly = d.new_only;
  const hasSizes = d.has_sizes;
  const hasWarranty = d.has_warranty;
  const dlg = $<HTMLDialogElement>("#pdlg", ctx.view)!;
  const sel = (name: string, values: string[], current: string | null | undefined, label: (v: string) => string, allowEmpty = false) =>
    html`<select name="${name}">${allowEmpty ? html`<option value="">—</option>` : ""}${values.map(
      (v) => html`<option value="${v}" ${v === current ? html`selected` : ""}>${label(v)}</option>`,
    )}</select>`;

  // Photos: uploads (/uploads/…) and/or https links, main photo first. Without any,
  // the shop shows the SVG illustration in the chosen colour.
  const MAX_PHOTOS = 8;
  const images: string[] = [...(p?.images ?? (p?.image_url ? [p.image_url] : []))];
  // Sizes: preset chips for the product type (clothing XS–XXL, shoes EU 20–48) + free extras.
  const chosen = new Set(p?.sizes ?? []);
  const ownPresets = p?.illustration === "shoes" ? SHOE_SIZES : CLOTHING_SIZES;
  const extraSizes = (p?.sizes ?? []).filter((x) => !ownPresets.includes(x));

  mount(
    dlg,
    html`<form method="dialog" id="pform" class="form-grid" novalidate>
      <div class="modal-head"><h2>${p ? t("bo.edit_product") : t("bo.new_product")}</h2>
        <button type="button" class="icon-btn" value="cancel" id="pclose" aria-label="${t("bo.cancel")}">${icon("close")}</button></div>
      <label>${t("bo.name_fr")}<input name="name_fr" required maxlength="120" value="${p?.name_fr ?? ""}" /></label>
      <label>${t("bo.name_ar")}<input name="name_ar" required maxlength="120" dir="rtl" value="${p?.name_ar ?? ""}" /></label>
      <label class="span2">${t("bo.desc_fr")}<textarea name="description_fr" rows="2" maxlength="2000">${p?.description_fr ?? ""}</textarea></label>
      <label class="span2">${t("bo.desc_ar")}<textarea name="description_ar" rows="2" maxlength="2000" dir="rtl">${p?.description_ar ?? ""}</textarea></label>
      <label>${t("bo.price")}<input name="price" type="number" min="0.1" step="0.001" required value="${p?.price ?? ""}" dir="ltr" /></label>
      <label>${t("bo.old_price")}<input name="old_price" type="number" min="0" step="0.001" value="${p?.old_price ?? ""}" dir="ltr" /></label>
      ${newOnly
        ? html`<p class="note glass span2">${icon("sparkle")} ${t("bo.new_only")}<input type="hidden" name="condition" value="new" /></p>`
        : html`<label>${t("bo.condition")}${sel("condition", ["new", "used"], p?.condition ?? "new", (v) => (v === "used" ? usedLabel(d) : t("cond.new")))}</label>
      <label>${t("bo.grade")}${sel("grade", GRADES, p?.grade, (v) => t(`grade.${v}` as Key), true)}</label>`}
      <label>${t("bo.category")}${sel("category", CATS, p?.category ?? CATS[0], catName)}</label>
      <div class="kind-field">
        <label for="pkind">${t("bo.kind")}</label>
        <div class="kind-row">
          <select name="kind" id="pkind"></select>
          <button type="button" class="btn ghost kind-add" id="ptype-open" title="${t("bo.new_type")}">${icon("plus")}<span>${t("bo.new_type")}</span></button>
        </div>
      </div>
      <div class="type-quick span2" id="ptype-new" hidden>
        <b>${icon("plus")} ${t("bo.new_type")}</b>
        <div class="form-grid">
          <label>${t("bo.type_name_fr")}<input id="ptype-fr" maxlength="60" /></label>
          <label>${t("bo.type_name_ar")}<input id="ptype-ar" maxlength="60" dir="rtl" /></label>
          <label class="span2">${t("bo.illustration")}<select id="ptype-illu">
            ${ILLUSTRATIONS.map((k) => {
              return html`<option value="${k}">${drawingName(k)}</option>`;
            })}</select></label>
        </div>
        <p class="form-error" id="ptype-err" role="alert"></p>
        <div class="modal-actions">
          <button type="button" class="btn sm ghost" id="ptype-cancel">${t("bo.cancel")}</button>
          <button type="button" class="btn sm primary" id="ptype-save">${icon("check")} ${t("bo.create")}</button>
        </div>
      </div>
      <label>${t("bo.stock")}<input name="stock" type="number" min="0" step="1" value="${p?.stock ?? 1}" dir="ltr" /></label>
      <label>${t("bo.brand")}<input name="brand" id="pbrand" maxlength="60" value="${p?.brand ?? ""}" />
        <span class="hint">${t("bo.brand_hint")}</span></label>
      ${!hasWarranty ? "" : html`<label>${t("bo.warranty")}<input name="warranty_months" type="number" min="0" max="120" step="1" value="${p?.warranty_months ?? ""}" dir="ltr" /></label>`}
      ${hasSizes ? html`<fieldset class="size-picker span2">
        <legend id="psizes-legend"></legend>
        <div class="size-tools" id="psizes-tools">
          <button type="button" class="btn sm ghost" id="psizes-all">${t("bo.select_all")}</button>
          <button type="button" class="btn sm ghost" id="psizes-none">${t("bo.clear_sizes")}</button>
          <span class="hint">${t("bo.sizes_hint")}</span>
        </div>
        <div class="seg size-systems" id="psizes-sys" role="group" aria-label="${t("bo.size_system")}">
          ${(Object.keys(SIZE_SYSTEMS) as SizeSystem[]).map(
            (k) => html`<button type="button" class="seg-btn" data-sys="${k}">${t(`bo.size_sys_${k}`)}<span class="sys-count"></span></button>`,
          )}
        </div>
        <div class="size-grid" id="psizes" dir="ltr"></div>
        <label>${t("bo.sizes_extra")}<input id="psizes-extra" maxlength="80" dir="ltr" value="${extraSizes.join(", ")}" /></label>
      </fieldset>` : ""}
      <fieldset class="photo-field span2">
        <legend>${t("bo.photos")}</legend>
        <div class="photo-preview" id="ppreview" aria-label="${t("bo.preview")}"></div>
        <div class="photo-controls">
          <ul class="gallery" id="pgallery" aria-label="${t("bo.photos")}"></ul>
          <div class="photo-buttons">
            <label class="btn file-btn" id="pupload">${icon("upload")} <span>${t("bo.add_photos")}</span>
              <input type="file" id="pfile" accept="image/jpeg,image/png,image/webp" multiple class="sr-only" /></label>
            <span class="muted" id="pcount"></span>
          </div>
          <p class="hint">${t("bo.photo_hint")}</p>
          <label for="purl">${t("bo.image_url")}</label>
          <div class="link-row">
            <input id="purl" type="url" maxlength="500" dir="ltr" placeholder="https://…" />
            <button type="button" class="btn" id="purl-add">${icon("plus")} ${t("bo.add_link")}</button>
          </div>
          <fieldset class="swatches" id="pswatches"><legend>${t("bo.palette")}</legend>
            ${Object.entries(PALETTES).map(
              ([name, [a, b]]) => html`<label class="swatch" title="${name}" style="--a:${a};--b:${b}">
                <input type="radio" name="palette" value="${name}" ${name === (p?.palette ?? d.palette) ? html`checked` : ""} /><span class="sr-only">${name}</span></label>`,
            )}
          </fieldset>
        </div>
      </fieldset>
      <label class="check span2"><input type="checkbox" name="active" ${p?.active === false ? "" : html`checked`} /> ${t("bo.active")}</label>
      <p class="form-error span2" role="alert"></p>
      <div class="modal-actions span2">
        <button type="button" class="btn ghost" id="pcancel">${t("bo.cancel")}</button>
        <button type="submit" class="btn primary">${icon("check")} ${t("bo.save")}</button>
      </div>
    </form>`,
  );
  const form = $<HTMLFormElement>("#pform", dlg)!;
  $("#pclose", dlg)!.onclick = $("#pcancel", dlg)!.onclick = () => dlg.close();

  attachCombobox($<HTMLInputElement>("#pbrand", dlg)!, brands.map((b) => b.name));
  const kindSel = $<HTMLSelectElement>("#pkind", dlg)!;
  const fillKinds = (selected: string) =>
    mount(kindSel, html`${types.map((ty) => html`<option value="${ty.key}" ${ty.key === selected ? html`selected` : ""}>${typeName(ty)}</option>`)}`);
  fillKinds(p?.kind ?? types[0]?.key ?? "");
  const kindIllu = () => types.find((ty) => ty.key === kindSel.value)?.illustration ?? kindSel.value;

  // Quick "new type" panel inside the product form
  const quick = $("#ptype-new", dlg)!;
  const toggleQuick = (open: boolean) => {
    quick.hidden = !open;
    $("#ptype-err", dlg)!.textContent = "";
    if (open) $<HTMLInputElement>("#ptype-fr", dlg)!.focus();
  };
  $("#ptype-open", dlg)!.onclick = () => toggleQuick(quick.hidden);
  $("#ptype-cancel", dlg)!.onclick = () => toggleQuick(false);
  quick.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault(); // don't submit the product form
      $<HTMLButtonElement>("#ptype-save", dlg)!.click();
    }
  });
  $("#ptype-save", dlg)!.onclick = async () => {
    try {
      const { type } = await api.post<{ type: ProductType }>("/admin/types", {
        department: dept,
        name_fr: $<HTMLInputElement>("#ptype-fr", dlg)!.value,
        name_ar: $<HTMLInputElement>("#ptype-ar", dlg)!.value,
        illustration: $<HTMLSelectElement>("#ptype-illu", dlg)!.value,
      });
      types.push(type);
      fillKinds(type.key);
      kindSel.dispatchEvent(new Event("change", { bubbles: true }));
      $<HTMLInputElement>("#ptype-fr", dlg)!.value = "";
      $<HTMLInputElement>("#ptype-ar", dlg)!.value = "";
      toggleQuick(false);
      toast(t("bo.type_created"));
    } catch (err) {
      $("#ptype-err", dlg)!.textContent = tErr((err as ApiError).code);
    }
  };

  const urlInput = $<HTMLInputElement>("#purl", dlg)!;
  const fileInput = $<HTMLInputElement>("#pfile", dlg)!;
  const preview = $("#ppreview", dlg)!;
  const gallery = $("#pgallery", dlg)!;
  const errBox = $(".form-error", form)!;
  const refresh = (busy = false) => {
    const fd = new FormData(form);
    mount(
      preview,
      busy
        ? html`<span class="muted">${t("bo.uploading")}</span>`
        : images.length
          ? html`<img src="${images[0]}" alt="" />`
          : html`<div class="product-illu">${garment(kindIllu(), String(fd.get("palette")), "")}</div>`,
    );
    mount(
      gallery,
      html`${images.map(
        (src, i) => html`<li class="gallery-item ${i === 0 ? "main" : ""}">
          <img src="${src}" alt="${t("product.photo_n", { n: i + 1 })}" />
          ${i === 0 ? html`<span class="gallery-badge">${t("bo.main_photo")}</span>` : ""}
          <span class="gallery-tools">
            <button type="button" class="icon-btn sm" data-gmove="-1" data-i="${i}" aria-label="${t("bo.move_before")}" ${i === 0 ? html`disabled` : ""}>${icon("back", "flip-rtl")}</button>
            <button type="button" class="icon-btn sm" data-gmove="1" data-i="${i}" aria-label="${t("bo.move_after")}" ${i === images.length - 1 ? html`disabled` : ""}>${icon("arrow", "flip-rtl")}</button>
            <button type="button" class="icon-btn sm danger" data-gdel="${i}" aria-label="${t("bo.remove_photo")}">${icon("trash")}</button>
          </span>
        </li>`,
      )}`,
    );
    $("#pcount", dlg)!.textContent = `${images.length} / ${MAX_PHOTOS}`;
    $("#pupload", dlg)!.classList.toggle("disabled", images.length >= MAX_PHOTOS);
    fileInput.disabled = images.length >= MAX_PHOTOS;
    $("#pswatches", dlg)!.classList.toggle("dim", images.length > 0);
  };
  refresh();
  gallery.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest("button");
    if (!btn) return;
    if (btn.dataset.gdel !== undefined) images.splice(+btn.dataset.gdel, 1);
    else if (btn.dataset.gmove) {
      const i = +btn.dataset.i!;
      const j = i + +btn.dataset.gmove;
      [images[i], images[j]] = [images[j], images[i]];
    }
    refresh();
  });
  const addLink = () => {
    const url = urlInput.value.trim();
    if (!url) return;
    if (!/^https:\/\/\S{4,}$/.test(url)) return void (errBox.textContent = t("err.invalid_image_url"));
    if (images.length >= MAX_PHOTOS) return void (errBox.textContent = t("err.invalid_images"));
    errBox.textContent = "";
    if (!images.includes(url)) images.push(url);
    urlInput.value = "";
    refresh();
  };
  $("#purl-add", dlg)!.onclick = addLink;
  urlInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault(); // add the link, don't submit the product form
      addLink();
    }
  });

  // open on the size system holding most of the product's sizes (letters by default)
  let sizeSys: SizeSystem = (Object.keys(SIZE_SYSTEMS) as SizeSystem[]).reduce((best, k) =>
    SIZE_SYSTEMS[k].filter((v) => chosen.has(v)).length > SIZE_SYSTEMS[best].filter((v) => chosen.has(v)).length ? k : best,
  "letters" as SizeSystem);
  const presets = (): readonly string[] => (kindIllu() === "shoes" ? SHOE_SIZES : SIZE_SYSTEMS[sizeSys]);
  const sizeGrid = $("#psizes", dlg);
  // how many sizes are ticked in each system, so none is forgotten when switching
  const updateSysCounts = () =>
    dlg.querySelectorAll<HTMLElement>("#psizes-sys [data-sys]").forEach((b) => {
      const n = SIZE_SYSTEMS[b.dataset.sys as SizeSystem].filter((v) => chosen.has(v)).length;
      b.querySelector(".sys-count")!.textContent = n ? ` (${n})` : "";
    });
  if (sizeGrid) {
    // clothing only: XS–XXL, or EU 20–48 when the type is shoes
    const renderSizes = () => {
      const shoes = presets() === SHOE_SIZES;
      $("#psizes-legend", dlg)!.textContent = t(shoes ? "bo.shoe_sizes" : "bo.sizes");
      $("#psizes-tools", dlg)!.hidden = shoes;
      const sys = $("#psizes-sys", dlg)!;
      sys.hidden = shoes;
      sys.querySelectorAll<HTMLButtonElement>("[data-sys]").forEach((b) => {
        const on = b.dataset.sys === sizeSys;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", String(on));
      });
      updateSysCounts();
      sizeGrid.classList.toggle("is-range", shoes);
      if (shoes) {
        // Shoes: a "from … to …" pair of drop-downs instead of 29 buttons.
        const picked = SHOE_SIZES.filter((v) => chosen.has(v));
        const opts = (current: string | undefined) =>
          html`<option value="">${t("bo.shoe_none")}</option>${SHOE_SIZES.map(
            (v) => html`<option value="${v}" ${v === current ? html`selected` : ""}>${v}</option>`,
          )}`;
        mount(
          sizeGrid,
          html`<label>${t("bo.shoe_from")}<select id="pshoe-from">${opts(picked[0])}</select></label>
            <label>${t("bo.shoe_to")}<select id="pshoe-to">${opts(picked[picked.length - 1])}</select></label>
            <p class="hint">${t("bo.shoe_hint")}</p>`,
        );
        return;
      }
      mount(
        sizeGrid,
        html`${presets().map(
          (v) => html`<label class="size-chip"><input type="checkbox" value="${v}" ${chosen.has(v) ? html`checked` : ""} /><span>${v}</span></label>`,
        )}`,
      );
    };
    renderSizes();
    sizeGrid.addEventListener("change", (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      if (el instanceof HTMLSelectElement) {
        // keep the range in order: picking only one end means a single size
        const from = $<HTMLSelectElement>("#pshoe-from", dlg)!;
        const to = $<HTMLSelectElement>("#pshoe-to", dlg)!;
        if (!from.value || !to.value) from.value = to.value = el.value; // one end only → single size
        if (+from.value > +to.value) [from.value, to.value] = [to.value, from.value]; // 41 → 30 means 30 → 41
        SHOE_SIZES.forEach((v) => chosen.delete(v));
        if (from.value) SHOE_SIZES.filter((v) => +v >= +from.value && +v <= +to.value).forEach((v) => chosen.add(v));
        return;
      }
      if (el.checked) chosen.add(el.value);
      else chosen.delete(el.value);
      updateSysCounts();
    });
    $<HTMLSelectElement>("[name=kind]", dlg)!.addEventListener("change", renderSizes);
    $("#psizes-sys", dlg)!.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-sys]");
      if (!b) return;
      sizeSys = b.dataset.sys as SizeSystem;
      renderSizes();
    });
    $("#psizes-all", dlg)!.onclick = () => {
      presets().forEach((v) => chosen.add(v));
      renderSizes();
    };
    $("#psizes-none", dlg)!.onclick = () => {
      presets().forEach((v) => chosen.delete(v));
      renderSizes();
    };
  }

  form.addEventListener("change", (e) => {
    if ((e.target as HTMLElement).id !== "pfile") refresh();
  });
  fileInput.onchange = async () => {
    const files = [...(fileInput.files ?? [])].slice(0, MAX_PHOTOS - images.length);
    fileInput.value = "";
    if (!files.length) return;
    errBox.textContent = "";
    refresh(true);
    for (const file of files) {
      try {
        const fdata = new FormData();
        fdata.append("file", await prepareImage(file).catch(() => file), "photo");
        images.push((await api.upload<{ url: string }>("/admin/uploads", fdata)).url);
      } catch (err) {
        errBox.textContent = tErr((err as ApiError).code ?? "invalid_image");
      }
    }
    refresh();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const body: Record<string, unknown> = Object.fromEntries(fd.entries());
    body.active = fd.has("active");
    body.grade = body.condition === "used" ? body.grade || null : null;
    body.images = images;
    body.department = dept;
    if (sizeGrid) {
      const extra = $<HTMLInputElement>("#psizes-extra", dlg)!.value.split(/[,\s]+/).filter(Boolean);
      // clothing: every system in order (letters, EU, kids); shoes: the range only
      const all = kindIllu() === "shoes" ? SHOE_SIZES : CLOTHING_SIZES;
      body.sizes = [...all.filter((v) => chosen.has(v)), ...extra];
    } else {
      body.sizes = [];
    }
    try {
      if (p) await api.put(`/admin/products/${p.id}`, body);
      else await api.post("/admin/products", body);
      dlg.close();
      toast(t("bo.saved"));
      productsAdminPage(ctx, dept);
    } catch (err) {
      $(".form-error", form)!.textContent = tErr((err as ApiError).code);
    }
  };
  dlg.showModal();
}
