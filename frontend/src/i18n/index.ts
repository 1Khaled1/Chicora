import { ar } from "./ar";
import { fr, type Key } from "./fr";

export type Lang = "fr" | "ar";
const dicts = { fr, ar };
const STORAGE_KEY = "chicora.lang";

let current: Lang = (localStorage.getItem(STORAGE_KEY) as Lang) === "ar" ? "ar" : "fr"; // French by default

export const lang = () => current;

export function setLang(l: Lang) {
  current = l;
  localStorage.setItem(STORAGE_KEY, l);
  applyLang();
}

export function applyLang() {
  document.documentElement.lang = current;
  document.documentElement.dir = current === "ar" ? "rtl" : "ltr";
}

export function t(key: Key, vars?: Record<string, string | number>): string {
  let s: string = dicts[current][key] ?? fr[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

/** Translate an API error code, falling back to a generic message. */
export function tErr(code: string): string {
  const key = `err.${code}` as Key;
  return key in fr ? t(key) : t("err.generic");
}

export function money(v: number): string {
  const n = new Intl.NumberFormat(current === "ar" ? "ar-TN" : "fr-TN", {
    minimumFractionDigits: v % 1 ? 3 : 0,
    maximumFractionDigits: 3,
  }).format(v);
  return `${n} ${t("currency")}`;
}

export function date(ts: number | null | undefined): string {
  if (!ts) return t("bo.never");
  return new Intl.DateTimeFormat(current === "ar" ? "ar-TN" : "fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ts * 1000));
}

/** Pick the localized field of a bilingual record: name_fr / name_ar. */
export function loc(rec: object, field: string): string {
  const r = rec as Record<string, unknown>;
  return String(r[`${field}_${current}`] || r[`${field}_fr`] || "");
}
