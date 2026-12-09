export interface Ctx {
  params: Record<string, string>;
  query: URLSearchParams;
  view: HTMLElement;
  path: string;
}
type Page = (ctx: Ctx) => void | Promise<void>;

const routes: { re: RegExp; keys: string[]; page: Page }[] = [];
let notFound: Page = () => {};
let afterRender: (path: string) => void = () => {};
let renderId = 0;

export function route(pattern: string, page: Page) {
  const keys: string[] = [];
  const re = new RegExp(
    "^" + pattern.replace(/\/:(\w+)/g, (_, k) => (keys.push(k), "/([^/]+)")) + "/?$",
  );
  routes.push({ re, keys, page });
}

export const fallback = (p: Page) => (notFound = p);
export const onRendered = (fn: (path: string) => void) => (afterRender = fn);

export function navigate(to: string) {
  if (location.hash === `#${to}`) render();
  else location.hash = to;
}

export function currentPath() {
  return (location.hash.slice(1) || "/").split("?")[0];
}

export async function render() {
  const id = ++renderId;
  const [path, qs = ""] = (location.hash.slice(1) || "/").split("?");
  const view = document.getElementById("view")!;
  const ctx: Ctx = { params: {}, query: new URLSearchParams(qs), view, path };
  const hit = routes.find((r) => r.re.test(path));
  if (hit) {
    const m = path.match(hit.re)!;
    hit.keys.forEach((k, i) => (ctx.params[k] = decodeURIComponent(m[i + 1])));
  }
  view.classList.remove("page-in");
  await (hit ? hit.page : notFound)(ctx);
  if (id !== renderId) return; // a newer navigation won
  void view.offsetWidth;
  view.classList.add("page-in");
  afterRender(path);
}

export function startRouter() {
  window.addEventListener("hashchange", () => {
    render();
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  });
  render();
}
