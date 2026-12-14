export class ApiError extends Error {
  constructor(public code: string, public status: number) {
    super(code);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  const isForm = body instanceof FormData;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: {
        "X-Chicora": "1", // CSRF guard header, see backend/app/security.py
        ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("network", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || "generic", res.status);
  return data as T;
}

export const api = {
  get: <T>(p: string) => request<T>("GET", p),
  post: <T>(p: string, b: unknown = {}) => request<T>("POST", p, b),
  put: <T>(p: string, b: unknown) => request<T>("PUT", p, b),
  patch: <T>(p: string, b: unknown) => request<T>("PATCH", p, b),
  del: <T>(p: string) => request<T>("DELETE", p),
  upload: <T>(p: string, form: FormData) => request<T>("POST", p, form),
};

export interface User {
  id: string;
  email: string;
  name: string;
  role: "superadmin" | "admin";
  status: "active" | "suspended";
  created_at: number;
  last_login_at: number | null;
}

export interface Product {
  id: string;
  name_fr: string;
  name_ar: string;
  description_fr: string;
  description_ar: string;
  price: number;
  old_price: number | null;
  condition: "new" | "used";
  grade: "like_new" | "very_good" | "good" | null;
  department: string;
  category: string;
  warranty_months: number | null;
  kind: string;
  kind_label_fr: string;
  kind_label_ar: string;
  illustration: string;
  category_label_fr: string;
  category_label_ar: string;
  sizes: string[];
  stock: number;
  image_url: string | null; // main photo
  images: string[]; // all photos, main first
  palette: string;
  brand: string;
  active?: boolean;
  created_at: number;
}

export interface Category {
  id: string;
  key: string;
  name_fr: string;
  name_ar: string;
  products?: number;
}

export interface Department {
  key: string;
  name_fr: string;
  name_ar: string;
  description_fr: string;
  description_ar: string;
  icon: string;
  illustration: string;
  palette: string;
  new_only: boolean;
  has_sizes: boolean;
  has_warranty: boolean;
  used_word: "second_hand" | "occasion";
  position: number;
  active: boolean;
  builtin: boolean;
  categories: Category[];
  products?: number;
}

export interface ProductType {
  key: string;
  department: string;
  name_fr: string;
  name_ar: string;
  illustration: string;
  builtin: boolean;
  products?: number;
}

export interface Brand {
  id: string;
  name: string;
  department: string;
}

export type OrderStatus =
  | "pending" | "confirmed" | "preparing" | "handed_over" | "tracking_available" | "in_delivery" | "delivered" | "cancelled";

export interface OrderItem {
  product_id: string;
  name_fr: string;
  name_ar: string;
  size: string;
  qty: number;
  unit_price: number;
  image_url?: string | null;
  illustration?: string;
  palette?: string;
  brand?: string;
}

export interface Order {
  id: string;
  number: string;
  customer: { name: string; phone: string; city: string; address: string };
  customer_note: string;
  items: OrderItem[];
  total: number;
  payment: string;
  status: OrderStatus;
  history: { status: OrderStatus; at: number; by: string | null }[];
  carrier: string;
  tracking_number: string;
  internal_note: string;
  created_at: number;
}
