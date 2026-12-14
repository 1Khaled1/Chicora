// Catalogue structure on the frontend.
// Departments (tabs), their categories, product types and brands are data managed in the
// backoffice: see state.ts (departments) and GET /api/types, /api/admin/brands.
import type { Department } from "./api";
import { t } from "./i18n";
import type { Key } from "./i18n/fr";

export type Dept = string;

/** Every built-in SVG drawing, grouped the way they are offered in pickers. */
export const ILLUSTRATION_GROUPS: string[][] = [
  ["tshirt", "shirt", "dress", "jacket", "jeans", "hoodie", "shoes"],
  ["fridge", "washer", "dishwasher", "stove", "microwave", "aircon", "vacuum", "blender", "other"],
  ["bag", "wallet", "belt", "watch", "sunglasses", "jewelry", "cap", "scarf"],
];
export const ILLUSTRATIONS = ILLUSTRATION_GROUPS.flat();

/** Icons a department can use in the menu. Must match ICONS in backend/app/departments.py. */
export const DEPT_ICONS = ["hanger", "washer", "watch", "shop", "sparkle", "box", "leaf", "tag", "image", "home", "truck", "bag"];
export const PALETTE_NAMES = ["rose", "sand", "ink", "olive", "sky", "plum", "steel"];

/** Clothing size systems, picked with a switch in the product form. */
export const LETTER_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL"];
export const EU_SIZES = Array.from({ length: 13 }, (_, i) => String(32 + 2 * i)); // EU 32 → 56 (trousers, jeans)
export const KIDS_SIZES = ["3M", "6M", "12M", "18M", "2A", "3A", "4A", "5A", "6A", "8A", "10A", "12A", "14A", "16A"];
export const SIZE_SYSTEMS = { letters: LETTER_SIZES, eu: EU_SIZES, kids: KIDS_SIZES } as const;
export type SizeSystem = keyof typeof SIZE_SYSTEMS;
export const CLOTHING_SIZES = [...LETTER_SIZES, ...EU_SIZES, ...KIDS_SIZES];
export const SHOE_SIZES = Array.from({ length: 29 }, (_, i) => String(20 + i)); // EU 20 (baby) → 48

/** "Seconde main" or "Occasion", depending on the department. */
export const usedLabel = (d: Department | undefined) =>
  t((d?.used_word === "occasion" ? "cond.used_appliance" : "cond.used") as Key);
