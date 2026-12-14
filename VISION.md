# Chicora — Vision

> **Living document.** Every change to the project updates this file in the same commit:
> tick the roadmap, add a line to the *Journal*, and record any new decision.
> If code and this file disagree, fix one of them before merging.

<p align="center"><img src="docs/brand/logo.svg" alt="Chicora" width="360"></p>

## 1. What Chicora is

Chicora is an online shop for Tunisia organised in departments (*rayons*, one tab each),
with cash on delivery. Departments and their categories are managed from the backoffice
(*Rayons & catégories*), so new tabs can be added without code. It started with three. The first two sell **new** and **hand-checked second-hand / occasion** items side
by side:

- **Vêtements** — clothes, shoes and accessories (sizes XXS–5XL, EU 32–56, kids 3 months–16 years; shoes EU 20–48).
- **Électroménager** — fridges, washing machines, dishwashers, cookers, microwaves, air
  conditioners, small appliances (optional warranty in months, no sizes).
- **Accessoires** — **new only**: bags, wallets, belts, watches, sunglasses, jewellery,
  caps, scarves (categories Femme / Homme / Enfant / Unisexe; optional sizes and warranty).

It has two faces:

- **Storefront** — browse, filter new / used, product page, cart, order.
- **Backoffice** — one section per department (Vêtements, Électroménager, Accessoires),
  types & brands, orders, and administrator accounts.

**Live (Phase 1):** https://chicora-a3ee.onrender.com · backoffice: https://chicora-a3ee.onrender.com/#/login
(Render free web service `chicora`, Frankfurt, auto-deploys branch `claude/upbeat-feynman-rrswti`.)

## 2. Fixed principles (do not break these)

| # | Principle | What it means in practice |
|---|-----------|---------------------------|
| P1 | **French first, Arabic equal** | French is the default language. Every user-facing string exists in `fr.ts` *and* `ar.ts`. Arabic switches the whole layout to RTL (`dir="rtl"`); CSS uses logical properties (`inset-inline`, `margin-inline`) so nothing is hard-coded left/right. |
| P2 | **Simple, light, static** | Light mode only. Cloudflare-style palette: white / `#f7f7f8` surfaces, thin grey borders, one orange accent (`#f6821f`, hero `#ff6633`), dark text `#1d1d1f`, Inter font. Static background (no animation, no WebGL, no blur); the only colour block is the orange hero band with a static dot texture. Pill-shaped buttons. |
| P3 | **SVG only for icons and illustrations** | Icons are inline SVG from `src/ui/icons.ts` (24px grid, 1.7 stroke). No icon fonts, no PNG icons. Product illustrations are SVG until real photos exist. |
| P4 | **Mobile first, responsive** | Hamburger drawer under 920px, 44px minimum tap targets, no hover-only feature. |
| P5 | **Storage behind an interface** | Routes only talk to `Store` (`backend/app/storage/base.py`). Switching JSON → MariaDB must not touch a route. |
| P6 | **Security by default** | Passwords hashed with scrypt; sessions in HttpOnly/SameSite cookies; CSRF header on every write; login throttling; suspended accounts and password changes kill live sessions; prices and stock are always recomputed on the server; strict CSP. |
| P7 | **Accessible** | Keyboard reachable, visible focus, `aria-*` on decorative/interactive parts, `prefers-reduced-motion` respected (the WebGL wallpaper freezes to one frame). |
| P8 | **Free to run until it earns money** | Phase 1 runs on Render's free plan with no paid services. |

## 3. Stack

| Layer | Choice |
|-------|--------|
| Frontend | **Vite · TypeScript** (no framework, tiny safe `html` templating). Three.js + GLSL removed on 2026-12-09 for a static design. |
| Backend | **Flask** (Python 3.13) + gunicorn |
| Database | **MariaDB** — *postponed to Phase 2 (OVH VPS)*. Phase 1 uses a JSON file. |
| Hosting | **Render** free web service, Docker runtime (Phase 1) → **OVH VPS** (Phase 2) |
| Fonts | Inter (Latin) + IBM Plex Sans Arabic + JetBrains Mono — self-hosted via @fontsource (no third-party requests) |

## 4. Architecture

```
frontend/  (Vite build → frontend/dist)
  src/i18n/         fr.ts (default) · ar.ts (RTL)
  src/ui/           icons, layout (header + hamburger drawer), toasts
  src/pages/shop/   home · catalog · product · cart/checkout
  src/pages/auth/   login · reset-password
  src/pages/admin/  dashboard · products · orders · admins · account
backend/
  app/auth.py       login / logout / me / change-password / reset-password
  app/admins.py     super-admin only: create, suspend, activate, reset link
  app/catalog.py    public catalogue, backoffice product CRUD + stats
  app/orders.py     orders: checkout, delivery statuses + history, customer tracking
  app/media.py      photo upload (JPEG/PNG/WebP, 5 MB) and /uploads/<name>
  app/taxonomy.py   product types and brand suggestions (built-ins seeded on first boot)
  app/departments.py departments (shop tabs) + categories, with per-department rules
  app/storage/      Store interface · JsonStore (now) · MariaDBStore (Phase 2)
  sql/schema.sql    MariaDB schema, ready for Phase 2
Dockerfile          builds the frontend, then serves it from Flask
render.yaml         Render blueprint
```

One service serves both the API (`/api/*`) and the SPA (hash routing: `#/shop`, `#/admin`…).

### Roles

- **superadmin** — everything, plus the *Administrateurs* page: create admins, suspend /
  reactivate, generate a one-time password-reset link (valid 1 h). Cannot suspend itself
  or the last active superadmin.
- **admin** — products, orders, own account (change password).

Password reset works without email for now: a superadmin generates the link and hands it
over. Email delivery is Phase 3.

## 5. Roadmap

### Phase 1 — Showroom on Render (free) ✅ in progress
- [x] Logo and brand mark (`docs/brand/`)
- [x] ~~Liquid Glass theme, dark/light, Three.js wallpaper~~ → replaced by a static light theme (Cloudflare-style palette)
- [x] French default + Arabic RTL, language switch
- [x] Hamburger menu, responsive layout, SVG icon set
- [x] Storefront: home, catalogue (new/used, category, search, sort), product, cart, cash-on-delivery order
- [x] Login / logout, password change, one-time reset links
- [x] Admin management: create, suspend/reactivate, roles
- [x] Backoffice: dashboard, products CRUD, orders status
- [x] Product photos: up to 8 per article (uploads and/or https links, reorderable, first = main), resized in the browser; SVG illustration in a chosen colour when there is none; thumbnails on the product page
- [x] Size picker: clothing in three systems behind a switch — letters XXS → 5XL, EU numbers 32 → 56 (trousers, jeans), kids 3M → 16A — with a count per system (buttons), shoes EU 20 → 48 (baby to adult) as a *from … to …* pair of drop-downs, plus free sizes (jeans 36, kids 6A)
- [x] Électroménager department (new + occasion): shop filter, home cards, own backoffice section, warranty field, SVG illustrations
- [x] Product types managed in the backoffice (create from the product form or *Types & marques*, FR + AR names, SVG drawing); brand suggestions pre-filled (Nike, Adidas, Chanel, Samsung, Bosch…) and auto-extended
- [x] Accessoires department, new items only (enforced by the API; no Neuf/Occasion switch in the shop)
- [x] Departments and categories managed in the backoffice (*Rayons & catégories*): create a tab with its icon, drawing, colour and rules (new only, sizes, warranty, "Seconde main"/"Occasion"), reorder, hide, delete when empty; add/remove categories
- [x] Orders: detail page (customer, phone with call/WhatsApp, delivery address, note, items, total), search, status filters, delivery statuses with history (who/when), carrier + tracking number, internal note, print; customers follow their order at `#/suivi` (number + phone)
- [x] Backend tests (`backend/tests`)
- [x] Security testing: Bandit, pip-audit, npm audit, 33 attack tests (`scripts/security_check.py`) on every push, plus attack tests + OWASP ZAP against the live Render site (`.github/workflows/security.yml`, also weekly); PDF report in `docs/security/`
- [x] Browser regression test of the whole app (`tests/e2e/regression.cjs`, 66 checks) + `scripts/test-all.sh` + GitHub Actions on every push
- [x] Docker image + Render web service
- [ ] Set a custom domain (optional)

### Phase 2 — MariaDB on OVH VPS (after the VPS is bought)
- [ ] Provision VPS (Debian), MariaDB, nginx + TLS (Let's Encrypt), gunicorn under systemd
- [ ] Implement `MariaDBStore` (SQLAlchemy Core + PyMySQL), apply `backend/sql/schema.sql`
- [ ] Move login throttle to the DB (or Redis) so several workers can run
- [ ] Serve `DATA_DIR/uploads` directly from nginx
- [ ] Nightly database backup

### Phase 3 — Growth
- [ ] Transactional email (order confirmation, self-service password reset)
- [ ] Customer accounts and order tracking
- [ ] Online payment (Konnect / Flouci / D17)
- [ ] Sell-your-clothes flow for second-hand intake
- [ ] Audit log of admin actions

## 6. Decisions log

| Date | Decision | Why |
|------|----------|-----|
| 2026-12-09 | JSON-file storage behind a `Store` interface for Phase 1 | Database postponed until the OVH VPS; keeps the swap to MariaDB a one-file change. |
| 2026-12-09 | Single Docker service on Render (Flask serves the built SPA) | One free service, same-origin cookies, no CORS. |
| 2026-12-09 | Hash routing (`#/…`) | Works on any static host and needs no server rewrites. |
| 2026-12-09 | No frontend framework | Small bundle, full control of the glass/RTL details; a tiny escaped `html` template tag prevents XSS. |
| 2026-12-09 | Reset links instead of emails | No email provider yet; links are single-use, hashed at rest, 1-hour expiry. |
| 2026-12-09 | Drop Liquid Glass, Three.js and dark mode; static light theme in a Cloudflare-style palette | Owner asked for the simplest possible look, light mode only, no moving background. JS bundle went from ~520 kB to ~57 kB. |
| 2026-12-09 | Photos: upload, link or illustration, in that order of choice | Real pictures when we have the article, an external link when it is hosted elsewhere, a coloured SVG illustration otherwise. Uploads are resized to 1600px WebP in the browser (smaller, no EXIF/GPS) and checked by their magic bytes on the server; SVG uploads refused. |
| 2026-12-09 | One `products` collection with a `department` field (`fashion` / `appliances`) | Same cart, orders, photos and backoffice code for both; categories and types are validated per department (`CATEGORIES_BY_DEPT`, `KINDS_BY_DEPT` in `catalog.py`, mirrored in `frontend/src/catalog-meta.ts`). Products saved before the change count as `fashion`. |
| 2026-12-09 | Types and brands are data, not code | Admins can add a type without a deploy. A custom type reuses one of the built-in drawings and inherits its behaviour (e.g. the shoe drawing gives EU 20–48 sizes). Brands stay free text on the product; the list is only suggestions, extended automatically when a new brand is saved. |
| 2026-12-09 | Accessoires is its own department and new-only | Bags and scarves moved out of *Vêtements › Accessoires* (that category was removed) so the same items are not listed twice. `NEW_ONLY` in `catalog.py` forces `condition = new` server-side. |
| 2026-12-09 | Departments and categories are data (`departments`, `categories` collections) | The owner adds tabs like *Accessoires* from the backoffice. Each department record carries its rules (`new_only`, `has_sizes`, `has_warranty`, `used_word`) which the API enforces and the product form follows. A new department starts with one category and one generic type so it is usable at once. Deleting is refused while products exist; hiding is the safe alternative. The shop menu falls back to the hamburger when the tabs no longer fit. |
| 2026-12-14 | Order statuses follow the real delivery steps and keep a history | pending → confirmed → preparing → handed_over → tracking_available → in_delivery → delivered (+ cancelled, final, restocks). The tracking number is required from "numéro de suivi disponible". Each change records who and when; customers see the same steps (without address or internal note) with their order number + phone. Old `shipped` orders read as `handed_over`. |
| 2026-12-10 | Security is tested continuously, not once | Static analysis and dependency audits catch known flaws in our code and libraries; `security_check.py` attacks the running app (CSRF, access control, brute force, traversal, injection, uploads, headers) read-only against production; ZAP adds an independent passive scan. Test tools live in `requirements-dev.txt`, never in the production image. |
| 2026-12-10 | One command runs every test (`scripts/test-all.sh`) and CI runs it on each push | The browser test starts from a fresh server and covers every feature the owner asked for, so a change that breaks an earlier feature is caught before it reaches Render. Every new feature adds its own checks. |
| 2026-12-09 | gunicorn with 1 worker | JSON store and login throttle live in one process. Revisit in Phase 2. |
| 2026-12-14 | Clothing sizes come in three systems behind one switch | Letters (XXS–5XL), EU numbers (32–56) and kids (3M–16A) cover what shops sell without free typing. One product can mix systems; the switch shows how many sizes each holds, opens on the one with most, and the saved list keeps a fixed order (letters, EU, kids, then free sizes). |

## 7. Known limits (Phase 1)

- **Data is not persistent on Render free.** The disk is ephemeral and the service sleeps
  after ~15 minutes without traffic: every restart or deploy returns to the seed catalogue
  and the bootstrap superadmin only. Real data waits for Phase 2.
- First visit after sleep takes ~30–60 s (free-plan cold start).
- Uploaded photos live on the same ephemeral disk, so they are also wiped on restart.

## 8. Journal

- **2026-12-09** — Project bootstrapped: Flask API, Vite/TS SPA, Liquid Glass theme with
  Three.js wallpaper, FR/AR, storefront, backoffice, admin management (create, suspend,
  reset link), logo, Docker + Render deployment, VISION.md.
- **2026-12-09** — Render web service `chicora` created (free plan, Frankfurt, Docker):
  https://chicora-a3ee.onrender.com
- **2026-12-09** — Redesign: light mode only, static background, Cloudflare-style palette
  (orange hero band, white cards, pill buttons). Removed Three.js/GLSL, glass blur, travelling
  beam, cursor spotlight and theme toggle. Logo recoloured to orange.
- **2026-12-09** — Backoffice product form: photo upload with preview, replace/remove,
  external link kept as an option, colour swatches for the illustration fallback.
- **2026-12-09** — Size picker in the product form: clothing XS–XXL, shoe sizes 20–48 when
  the type is *Chaussures*, "other sizes" field kept; shop shows *Pointure* for shoes.
- **2026-12-09** — New *Électroménager* department (neuf + occasion): nav link, shop filter by
  department, home "Nos rayons" cards, 9 appliance types with SVG illustrations, warranty
  field; backoffice split into *Vêtements* and *Électroménager* sections, each with photo
  upload, link or illustration, and descriptions. 7 demo appliances seeded.
- **2026-12-09** — Backoffice *Types & marques* page (per department) and "+ Nouveau type"
  inside the product form; brand field with suggestions (73 fashion, 48 appliance brands
  pre-filled, new brands added on save). Type labels now come from the API.
- **2026-12-09** — Shoe sizes chosen with two drop-downs (*De la pointure … à la pointure …*)
  instead of 29 buttons; built-in types keep their natural order (T-shirt first).
- **2026-12-09** — Fix: a chosen brand could not be changed (the browser `<datalist>` only
  suggested brands matching the current text). Brand field is now an editable combobox
  (`ui/combobox.ts`): full list on click, filter while typing, clear button, keyboard
  navigation, new brands still allowed.
- **2026-12-09** — New *Accessoires* tab (new only): nav link, shop filter (no condition
  switch), home card, backoffice section, 8 built-in types with drawings, 47 accessory
  brands, 6 demo items. Bags/scarves moved there from Vêtements. Header switches to the
  hamburger below 1060px so the six links never wrap.
- **2026-12-09** — *Rayons & catégories* page: departments (shop tabs) and their categories
  are now data managed in the backoffice. Menu, shop filters, home cards, backoffice menu
  and dashboard are built from it. Old `#/admin/fashion`-style links redirect.
- **2026-12-10** — Full test run: 16 backend tests, build, 53/53 browser checks. Browser
  regression test added to the repo, `scripts/test-all.sh`, GitHub Actions workflow.
- **2026-12-10** — Several photos per article: upload several at once, add links, reorder,
  first is the main photo; product page thumbnails. API keeps `image_url` (= main photo) for
  older clients. Tests: 17 backend, 56/56 browser.
- **2026-12-10** — Security pass: Flask 3.1.2 → 3.1.3 (CVE-2026-27205), pytest → 9.2.0
  (CVE-2025-71176) and moved to dev-only requirements; attack-test script; security
  workflow with live Render scan; `/api/health` reports the deployed commit.
- **2026-12-10** — Security fixes from the review: rate limits used the first
  `X-Forwarded-For` entry, which a client can forge to dodge the login throttle — now the
  proxy-verified address (`PROXY_HOPS`); password spraying limited to 20 failures / 5 min
  per IP; orders limited to 5 / 10 min per IP. Live scan: 27/28, the "failure" was Render's
  firewall blocking an SQL-injection probe (403) before the app.
- **2026-12-10** — Security report generator: `scripts/security_report.py` (HTML from the
  tool outputs) + `scripts/html_to_pdf.cjs` (A4 PDF via Chromium).
- **2026-12-10** — Live scan showed the login throttle not triggering on Render (several
  proxies, so the last X-Forwarded-For hop changes per request). Added `CLIENT_IP_HEADER`
  (e.g. Cloudflare's CF-Connecting-IP) and an address-free log of the proxy headers to
  configure it from evidence.
- **2026-12-10** — Render evidence: 3 X-Forwarded-For entries, Cloudflare's CF-Connecting-IP =
  the visitor → `CLIENT_IP_HEADER=CF-Connecting-IP` set on Render (render.yaml). ZAP follow-up:
  fonts self-hosted (SRI alert gone, CSP without Google hosts), COOP + CORP headers added.
  35/35 attack tests locally.
- **2026-12-10** — Report content: today's 8 fixed findings and an assessment for every
  OWASP ZAP alert (fixed / accepted with reason).
- **2026-12-10** — Security report published: `docs/security/security-report-2026-12-10.pdf`
  (live Render: 31/31 attack tests, ZAP 0 high / 2 accepted medium; local 35/35; 0 code or
  dependency issues; 8 findings fixed).
- **2026-12-10** — Fix (reported on iPhone): the department switch was wider than the phone
  and pushed the whole shop page sideways (427px on a 390px screen). Switches now scroll
  inside their own box, the selected one is scrolled into view, the page can never scroll
  sideways. Browser test checks every shop page at 360px in FR + AR (66 checks).
- **2026-12-10** — Phones: the shop filter bar is replaced by one "Filtres" button at the top
  right (badge = number of active filters) opening a bottom panel: search, department,
  condition (hidden for new-only departments), categories of the chosen department, sort,
  "Effacer" and "Voir les résultats". Computers keep the bar.
- **2026-12-14** — Reported: the admin could not find orders. Logs showed his phone never
  opened the orders page: on phones the backoffice menu was an unlabelled icon strip with
  "Commandes" off-screen, and the dashboard count was not clickable. Fixed: labelled phone
  menu with Commandes second, clickable dashboard tiles + list of orders to process. New:
  order detail page, search, 8 delivery statuses with history, carrier + tracking number,
  internal note, print, stock restored on cancellation, customer tracking page `#/suivi`,
  readable order numbers `CH-YYMMDD-XXXX`. Logs also showed 6 restarts in 3 days, each wiping
  the orders (free plan) — persistence decision pending with the owner.
- **2026-12-14** — More clothing sizes: XXS and 3XL–5XL added to the letters, plus EU 32–56 and
  kids 3M–16A behind a switch above the size buttons. Fixed the form widening on phones (a
  fieldset grows to its widest child). e2e 70/70.
