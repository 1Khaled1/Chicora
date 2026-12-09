import { api, type Department, type User } from "./api";

// ---------- departments (shop tabs), managed in the backoffice ----------
let departments: Department[] = [];
let adminDepartments: Department[] = [];

/** Active departments, in menu order. Loaded at boot and after every backoffice change. */
export const depts = () => departments;
export const deptOf = (key: string | null | undefined) =>
  departments.find((d) => d.key === key) ?? adminDepartments.find((d) => d.key === key);

export async function loadDepartments(): Promise<Department[]> {
  try {
    departments = (await api.get<{ departments: Department[] }>("/departments")).departments;
  } catch {
    /* keep the previous list */
  }
  return departments;
}

/** All departments including hidden ones, with product counts (backoffice only). */
export const adminDepts = () => adminDepartments;
export async function loadAdminDepartments(): Promise<Department[]> {
  adminDepartments = (await api.get<{ departments: Department[] }>("/admin/departments")).departments;
  return adminDepartments;
}

// ---------- auth ----------
let user: User | null = null;
let loaded = false;

export const currentUser = () => user;

export async function loadUser(force = false): Promise<User | null> {
  if (loaded && !force) return user;
  try {
    user = (await api.get<{ user: User | null }>("/auth/me")).user;
  } catch {
    user = null;
  }
  loaded = true;
  return user;
}

export function setUser(u: User | null) {
  user = u;
  loaded = true;
}

// ---------- cart (kept in the browser; the server re-prices everything) ----------
export interface CartLine {
  product_id: string;
  size: string;
  qty: number;
}
const CART_KEY = "chicora.cart";

export function getCart(): CartLine[] {
  try {
    const v = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function saveCart(lines: CartLine[]) {
  localStorage.setItem(CART_KEY, JSON.stringify(lines));
  window.dispatchEvent(new CustomEvent("cart:change"));
}

export function addToCart(product_id: string, size: string, max: number) {
  const lines = getCart();
  const hit = lines.find((l) => l.product_id === product_id && l.size === size);
  if (hit) hit.qty = Math.min(hit.qty + 1, max, 10);
  else lines.push({ product_id, size, qty: 1 });
  saveCart(lines);
}

export const cartCount = () => getCart().reduce((n, l) => n + l.qty, 0);
