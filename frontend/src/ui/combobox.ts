import { t } from "../i18n";
import { html, mount } from "../lib/html";
import { icon } from "./icons";

/**
 * Turns a text input into an editable combobox (ARIA 1.2 pattern).
 * Unlike <datalist>, the full list is shown again when the field already holds a value,
 * so a chosen brand can always be changed. Free text stays allowed.
 */
export function attachCombobox(input: HTMLInputElement, options: string[]) {
  const id = `${input.id || input.name}-listbox`;
  const wrap = document.createElement("div");
  wrap.className = "combo";
  input.replaceWith(wrap);
  const list = document.createElement("ul");
  list.id = id;
  list.className = "combo-list";
  list.setAttribute("role", "listbox");
  list.hidden = true;
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "combo-clear";
  clear.setAttribute("aria-label", t("bo.clear_field"));
  mount(clear, icon("close"));
  wrap.append(input, clear, list);

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", id);
  input.setAttribute("aria-expanded", "false");
  input.autocomplete = "off";

  let shown: string[] = [];
  let active = -1;

  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const syncClear = () => (clear.hidden = !input.value);

  const render = () => {
    const q = norm(input.value);
    const exact = options.some((o) => norm(o) === q);
    // A value that is already a known brand shows the whole list, so it can be changed.
    shown = !q || exact ? options : options.filter((o) => norm(o).includes(q));
    mount(
      list,
      html`${shown.map(
        (o, i) => html`<li role="option" id="${id}-${i}" class="${i === active ? "active" : ""}" aria-selected="${norm(o) === q}">${o}</li>`,
      )}${q && !exact ? html`<li class="combo-new" aria-disabled="true">${t("bo.brand_new", { name: input.value.trim() })}</li>` : ""}`,
    );
    if (active >= 0) {
      input.setAttribute("aria-activedescendant", `${id}-${active}`);
      list.children[active]?.scrollIntoView({ block: "nearest" });
    } else {
      input.removeAttribute("aria-activedescendant");
      if (exact) list.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
    }
  };
  const open = () => {
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    render();
  };
  const close = () => {
    list.hidden = true;
    active = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  };
  const choose = (value: string) => {
    input.value = value;
    syncClear();
    close();
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };

  input.addEventListener("focus", open);
  input.addEventListener("click", open);
  input.addEventListener("input", () => {
    active = -1;
    syncClear();
    open();
  });
  input.addEventListener("blur", () => setTimeout(close, 120));
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (list.hidden) open();
      const n = shown.length;
      if (!n) return;
      active = e.key === "ArrowDown" ? (active + 1) % n : (active - 1 + n) % n;
      render();
    } else if (e.key === "Enter" && !list.hidden) {
      e.preventDefault(); // don't submit the product form while choosing
      if (active >= 0) choose(shown[active]);
      else close();
    } else if (e.key === "Escape" && !list.hidden) {
      e.preventDefault();
      e.stopPropagation(); // close the list, not the dialog
      close();
    }
  });
  list.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus in the input
  list.addEventListener("click", (e) => {
    e.preventDefault(); // the field sits in a <label>: don't let the click re-focus and reopen it
    const li = (e.target as HTMLElement).closest("li[role=option]");
    if (li) choose(li.textContent || "");
  });
  clear.addEventListener("click", () => {
    input.value = "";
    syncClear();
    input.focus();
    open();
  });
  syncClear();
}
