// Single source of truth for the catalogue structure on the frontend.
// Must match DEPARTMENTS / CATEGORIES_BY_DEPT in backend/app/catalog.py.
// Product types are not here: they are managed in the backoffice (GET /api/types).
export type Dept = "fashion" | "appliances";
export const DEPTS: Dept[] = ["fashion", "appliances"];

export const CATS_BY_DEPT: Record<Dept, string[]> = {
  fashion: ["women", "men", "kids", "accessories"],
  appliances: ["kitchen", "laundry", "climate", "small"],
};

/** Built-in SVG drawings a type can use, per department (any of them is allowed). */
export const ILLUSTRATIONS_BY_DEPT: Record<Dept, string[]> = {
  fashion: ["tshirt", "shirt", "dress", "jacket", "jeans", "hoodie", "bag", "shoes", "scarf"],
  appliances: ["fridge", "washer", "dishwasher", "stove", "microwave", "aircon", "vacuum", "blender", "other"],
};

export const CLOTHING_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
export const SHOE_SIZES = Array.from({ length: 29 }, (_, i) => String(20 + i)); // EU 20 (baby) → 48

export const isDept = (v: string | null): v is Dept => v === "fashion" || v === "appliances";
