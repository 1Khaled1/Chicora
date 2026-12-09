// Single source of truth for the catalogue structure on the frontend.
// Must match DEPARTMENTS / CATEGORIES_BY_DEPT in backend/app/catalog.py.
// Product types are not here: they are managed in the backoffice (GET /api/types).
export type Dept = "fashion" | "appliances" | "accessories";
export const DEPTS: Dept[] = ["fashion", "appliances", "accessories"];
/** Departments that only sell new items (no "used" condition, no grade). */
export const NEW_ONLY: Dept[] = ["accessories"];

export const CATS_BY_DEPT: Record<Dept, string[]> = {
  fashion: ["women", "men", "kids"],
  appliances: ["kitchen", "laundry", "climate", "small"],
  accessories: ["women", "men", "kids", "unisex"],
};

/** Built-in SVG drawings a type can use, per department (any of them is allowed). */
export const ILLUSTRATIONS_BY_DEPT: Record<Dept, string[]> = {
  fashion: ["tshirt", "shirt", "dress", "jacket", "jeans", "hoodie", "shoes"],
  appliances: ["fridge", "washer", "dishwasher", "stove", "microwave", "aircon", "vacuum", "blender", "other"],
  accessories: ["bag", "wallet", "belt", "watch", "sunglasses", "jewelry", "cap", "scarf"],
};

export const CLOTHING_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
export const SHOE_SIZES = Array.from({ length: 29 }, (_, i) => String(20 + i)); // EU 20 (baby) → 48

export const isDept = (v: string | null): v is Dept => DEPTS.includes(v as Dept);
