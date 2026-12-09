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

export const CLOTHING_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
export const SHOE_SIZES = Array.from({ length: 29 }, (_, i) => String(20 + i)); // EU 20 (baby) → 48

/** "Seconde main" or "Occasion", depending on the department. */
export const usedLabel = (d: Department | undefined) =>
  t((d?.used_word === "occasion" ? "cond.used_appliance" : "cond.used") as Key);
