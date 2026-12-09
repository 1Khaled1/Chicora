import { api, ApiError, type Department } from "../../api";
import { DEPT_ICONS, ILLUSTRATIONS, PALETTE_NAMES } from "../../catalog-meta";
import { loc, t, tErr } from "../../i18n";
import { $, $$, html, mount, type SafeHtml } from "../../lib/html";
import { navigate, type Ctx } from "../../router";
import { adminDepts, loadDepartments } from "../../state";
import { garment, PALETTES } from "../../ui/garment";
import { icon } from "../../ui/icons";
import { renderShell } from "../../ui/layout";
import { toast } from "../../ui/toast";
import { adminShell, boHead } from "./shell";

/** Backoffice page: create, edit, order, hide and delete shop departments (tabs) and their categories. */
export async function departmentsPage(ctx: Ctx) {
  const main = await adminShell(ctx.view, "/admin/departments");
  if (!main) return;
  const all = adminDepts();

  mount(
    main,
    html`${boHead(t("bo.departments"), html`<button class="btn primary" id="dnew">${icon("plus")} ${t("bo.new_department")}</button>`)}
    <p class="hint">${t("bo.departments_hint")}</p>
    <form class="glass card-pad dept-form" id="dcreate" hidden novalidate>
      <h2>${icon("plus")} ${t("bo.new_department")}</h2>
      ${deptFields(null)}
      <div class="form-grid">
        <label>${t("bo.first_category_fr")}<input name="category_fr" maxlength="60" placeholder="Général" /></label>
        <label>${t("bo.first_category_ar")}<input name="category_ar" maxlength="60" dir="rtl" placeholder="عام" /></label>
      </div>
      <p class="form-error" role="alert"></p>
      <div class="modal-actions">
        <button type="button" class="btn ghost" id="dcancel">${t("bo.cancel")}</button>
        <button type="submit" class="btn primary">${icon("check")} ${t("bo.create")}</button>
      </div>
    </form>

    <ul class="dept-list">
      ${all.map(
        (d, i) => html`<li class="glass card-pad dept-row ${d.active ? "" : "is-hidden"}">
          <div class="dept-row-head">
            <span class="dept-thumb">${garment(d.illustration, d.palette, "")}</span>
            <div class="dept-row-title">
              <h2>${icon(d.icon)} ${d.name_fr} <span class="muted" dir="rtl">${d.name_ar}</span></h2>
              <div class="dept-badges">
                <span class="pill">${t("bo.products_count", { n: d.products ?? 0 })}</span>
                ${d.new_only ? html`<span class="pill">${t("bo.badge_new_only")}</span>` : ""}
                ${d.has_sizes ? html`<span class="pill">${t("bo.badge_sizes")}</span>` : ""}
                ${d.has_warranty ? html`<span class="pill">${t("bo.badge_warranty")}</span>` : ""}
                ${d.active ? "" : html`<span class="pill pill-off">${t("bo.hidden_dept")}</span>`}
              </div>
            </div>
            <div class="row-actions">
              <button class="icon-btn sm" data-move="-1" data-key="${d.key}" aria-label="${t("bo.move_up")}" title="${t("bo.move_up")}" ${i === 0 ? html`disabled` : ""}>${icon("arrow", "rot-up")}</button>
              <button class="icon-btn sm" data-move="1" data-key="${d.key}" aria-label="${t("bo.move_down")}" title="${t("bo.move_down")}" ${i === all.length - 1 ? html`disabled` : ""}>${icon("arrow", "rot-down")}</button>
              <button class="btn sm ghost" data-toggle="${d.key}">${icon(d.active ? "pause" : "play")} ${d.active ? t("bo.hide") : t("bo.show")}</button>
              <button class="btn sm ghost" data-edit="${d.key}">${icon("edit")} ${t("bo.edit")}</button>
              <a class="btn sm ghost" href="#/admin/dept/${d.key}">${icon("box")} ${t("bo.products")}</a>
              <button class="icon-btn sm danger" data-del="${d.key}" data-name="${d.name_fr}" aria-label="${t("bo.delete")}" title="${d.products ? t("bo.in_use_hint") : t("bo.delete")}" ${d.products ? html`disabled` : ""}>${icon("trash")}</button>
            </div>
          </div>
          <div class="dept-cats">
            <b>${t("bo.categories")}</b>
            <ul class="brand-list">
              ${d.categories.map(
                (c) => html`<li class="brand-chip">${loc(c, "name")} <small class="muted">${c.products ?? 0}</small>
                  <button class="chip-x" data-del-cat="${c.id}" data-name="${c.name_fr}" aria-label="${t("bo.delete")} ${c.name_fr}"
                    title="${c.products ? t("bo.in_use_hint") : t("bo.delete")}" ${c.products || d.categories.length <= 1 ? html`disabled` : ""}>${icon("close")}</button></li>`,
              )}
            </ul>
            <form class="cat-form" data-add-cat="${d.key}" novalidate>
              <input name="name_fr" maxlength="60" placeholder="${t("bo.cat_name_fr")}" aria-label="${t("bo.cat_name_fr")}" />
              <input name="name_ar" maxlength="60" dir="rtl" placeholder="${t("bo.cat_name_ar")}" aria-label="${t("bo.cat_name_ar")}" />
              <button class="btn sm primary" type="submit">${icon("plus")} ${t("bo.add_category")}</button>
            </form>
          </div>
        </li>`,
      )}
    </ul>
    <dialog class="modal glass" id="ddlg"></dialog>`,
  );

  // Any change refreshes the page, the shop menu and the backoffice menu.
  const reload = async () => {
    await loadDepartments();
    renderShell();
    navigate("/admin/departments");
  };
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      await reload();
    } catch (e) {
      toast(tErr((e as ApiError).code), "error");
    }
  };

  const create = $<HTMLFormElement>("#dcreate", main)!;
  $("#dnew", main)!.onclick = () => {
    create.hidden = false;
    $<HTMLInputElement>("[name=name_fr]", create)!.focus();
  };
  $("#dcancel", main)!.onclick = () => (create.hidden = true);
  wirePickers(create);
  create.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/departments", formBody(create));
      toast(t("bo.dept_created"));
      await reload();
    } catch (err) {
      $(".form-error", create)!.textContent = tErr((err as ApiError).code);
    }
  };

  $$<HTMLButtonElement>("[data-move]", main).forEach(
    (b) => (b.onclick = () => run(() => api.patch(`/admin/departments/${b.dataset.key}`, { move: +b.dataset.move! }))),
  );
  $$<HTMLButtonElement>("[data-toggle]", main).forEach((b) => {
    const d = all.find((x) => x.key === b.dataset.toggle)!;
    b.onclick = () => run(() => api.patch(`/admin/departments/${d.key}`, { active: !d.active }), t("bo.saved"));
  });
  $$<HTMLButtonElement>("[data-del]", main).forEach(
    (b) =>
      (b.onclick = () => {
        if (confirm(t("bo.confirm_delete_department", { name: b.dataset.name! })))
          run(() => api.del(`/admin/departments/${b.dataset.del}`), t("bo.deleted"));
      }),
  );
  $$<HTMLButtonElement>("[data-del-cat]", main).forEach(
    (b) =>
      (b.onclick = () => {
        if (confirm(t("bo.confirm_delete_category", { name: b.dataset.name! })))
          run(() => api.del(`/admin/categories/${b.dataset.delCat}`), t("bo.deleted"));
      }),
  );
  $$<HTMLFormElement>("[data-add-cat]", main).forEach(
    (f) =>
      (f.onsubmit = (e) => {
        e.preventDefault();
        run(() => api.post(`/admin/departments/${f.dataset.addCat}/categories`, Object.fromEntries(new FormData(f).entries())), t("bo.category_added"));
      }),
  );
  $$<HTMLButtonElement>("[data-edit]", main).forEach(
    (b) => (b.onclick = () => openEdit(main, all.find((x) => x.key === b.dataset.edit)!, reload)),
  );
}

function openEdit(main: HTMLElement, d: Department, reload: () => Promise<void>) {
  const dlg = $<HTMLDialogElement>("#ddlg", main)!;
  mount(
    dlg,
    html`<form class="dept-form" id="dedit" novalidate>
      <div class="modal-head"><h2>${t("bo.edit_department")}</h2>
        <button type="button" class="icon-btn" id="dclose" aria-label="${t("nav.close")}">${icon("close")}</button></div>
      ${deptFields(d)}
      <p class="form-error" role="alert"></p>
      <div class="modal-actions">
        <button type="button" class="btn ghost" id="dcancel2">${t("bo.cancel")}</button>
        <button type="submit" class="btn primary">${icon("check")} ${t("bo.save")}</button>
      </div>
    </form>`,
  );
  const form = $<HTMLFormElement>("#dedit", dlg)!;
  wirePickers(form);
  $("#dclose", dlg)!.onclick = $("#dcancel2", dlg)!.onclick = () => dlg.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/admin/departments/${d.key}`, formBody(form));
      dlg.close();
      toast(t("bo.saved"));
      await reload();
    } catch (err) {
      $(".form-error", form)!.textContent = tErr((err as ApiError).code);
    }
  };
  dlg.showModal();
}

/** Fields shared by the create form and the edit dialog. */
function deptFields(d: Department | null): SafeHtml {
  const v = (k: keyof Department) => (d ? String(d[k] ?? "") : "");
  const checked = (on: boolean) => (on ? html`checked` : "");
  const icn = d?.icon ?? "shop";
  const ill = d?.illustration ?? "other";
  const pal = d?.palette ?? "sand";
  return html`<div class="form-grid">
      <label>${t("bo.dept_name_fr")}<input name="name_fr" required maxlength="60" value="${v("name_fr")}" /></label>
      <label>${t("bo.dept_name_ar")}<input name="name_ar" required maxlength="60" dir="rtl" value="${v("name_ar")}" /></label>
      <label>${t("bo.dept_desc_fr")}<input name="description_fr" maxlength="200" value="${v("description_fr")}" /></label>
      <label>${t("bo.dept_desc_ar")}<input name="description_ar" maxlength="200" dir="rtl" value="${v("description_ar")}" /></label>
    </div>
    <fieldset class="pick-field"><legend>${t("bo.dept_icon")}</legend>
      <div class="icon-picks">${DEPT_ICONS.map(
        (k) => html`<label class="pick" title="${k}"><input type="radio" name="icon" value="${k}" ${checked(k === icn)} />${icon(k)}<span class="sr-only">${k}</span></label>`,
      )}</div>
    </fieldset>
    <fieldset class="pick-field"><legend>${t("bo.dept_drawing")}</legend>
      <div class="drawing-picks" data-palette="${pal}">${ILLUSTRATIONS.map(
        (k) => html`<label class="pick drawing" title="${k}"><input type="radio" name="illustration" value="${k}" ${checked(k === ill)} />${garment(k, pal, "")}<span class="sr-only">${k}</span></label>`,
      )}</div>
    </fieldset>
    <fieldset class="swatches"><legend>${t("bo.dept_palette")}</legend>
      ${PALETTE_NAMES.map(
        (name) => html`<label class="swatch" title="${name}" style="--a:${PALETTES[name][0]};--b:${PALETTES[name][1]}">
          <input type="radio" name="palette" value="${name}" ${checked(name === pal)} /><span class="sr-only">${name}</span></label>`,
      )}
    </fieldset>
    <fieldset class="pick-field rules"><legend>${t("bo.dept_rules")}</legend>
      <label class="check"><input type="checkbox" name="new_only" ${checked(!!d?.new_only)} /> ${t("bo.rule_new_only")}</label>
      <label class="check"><input type="checkbox" name="has_sizes" ${checked(d ? d.has_sizes : true)} /> ${t("bo.rule_sizes")}</label>
      <label class="check"><input type="checkbox" name="has_warranty" ${checked(!!d?.has_warranty)} /> ${t("bo.rule_warranty")}</label>
      <label>${t("bo.used_word")}<select name="used_word">
        <option value="second_hand" ${d?.used_word !== "occasion" ? html`selected` : ""}>${t("cond.used")}</option>
        <option value="occasion" ${d?.used_word === "occasion" ? html`selected` : ""}>${t("cond.used_appliance")}</option>
      </select></label>
    </fieldset>`;
}

/** Re-colour the drawing thumbnails when the colour changes; grey out "used" wording for new-only. */
function wirePickers(form: HTMLFormElement) {
  const sync = () => {
    const pal = String(new FormData(form).get("palette") || "sand");
    $$<HTMLLabelElement>(".drawing", form).forEach((l) => {
      const input = l.querySelector("input")!;
      mount(l, html`${garment(input.value, pal, "")}<span class="sr-only">${input.value}</span>`);
      l.prepend(input);
    });
    const newOnly = (form.elements.namedItem("new_only") as HTMLInputElement).checked;
    (form.elements.namedItem("used_word") as HTMLSelectElement).disabled = newOnly;
  };
  form.addEventListener("change", (e) => {
    const name = (e.target as HTMLInputElement).name;
    if (name === "palette" || name === "new_only") sync();
  });
  sync();
}

function formBody(form: HTMLFormElement): Record<string, unknown> {
  const fd = new FormData(form);
  const body: Record<string, unknown> = Object.fromEntries(fd.entries());
  for (const k of ["new_only", "has_sizes", "has_warranty"]) body[k] = fd.has(k);
  if (!body.used_word) body.used_word = "second_hand"; // disabled select is not submitted
  return body;
}
