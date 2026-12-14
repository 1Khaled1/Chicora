// End-to-end regression test of the whole app (shop + backoffice), in a real browser.
// Run it with scripts/test-all.sh, which starts a fresh server first.
// Env: BASE_URL (default http://localhost:5055/), ADMIN_EMAIL, ADMIN_PASSWORD.
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const B = process.env.BASE_URL || 'http://localhost:5055/';
const ADMIN = process.env.ADMIN_EMAIL || 'admin@chicora.tn';
const PW = process.env.ADMIN_PASSWORD || 'Chicora2026x';
const PW2 = PW + 'Z9';
const results = [];
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);

/** A real 1200×1500 PNG photo, generated so the repo needs no binary fixture. */
function makePhoto(file, w = 1200, h = 1500, tint = 0) {
  const row = (y) => { const r = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { r[1 + x * 3] = (x * 255 / w + tint) & 255; r[2 + x * 3] = (y * 180 / h + 40) & 255; r[3 + x * 3] = 160; } return r; };
  const raw = Buffer.concat(Array.from({ length: h }, (_, y) => row(y)));
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  return file;
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chicora-e2e-'));
const PHOTO = makePhoto(path.join(tmp, 'photo.png'));
const PHOTO2 = makePhoto(path.join(tmp, 'photo2.png'), 900, 900, 120);

(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async (o) => {
    const p = await (await b.newContext(o)).newPage();
    p.on('pageerror', e => errs.push(e.message));
    // expected API refusals (4xx) and external image links are not app errors
    p.on('console', m => m.type() === 'error' && !/status of 4\d\d/.test(m.text()) && (m.location().url || '').startsWith(B) && errs.push(m.text()));
    return p;
  };
  const login = async (p, email, pw) => { await p.goto(B + '#/login'); await p.waitForTimeout(300); await p.fill('[name=email]', email); await p.fill('[name=password]', pw); await p.click('#login button[type=submit]'); await p.waitForTimeout(800); };
  const p = await mk({ viewport: { width: 1360, height: 1000 } });

  // ---------- storefront ----------
  await p.goto(B); await p.waitForTimeout(800);
  check('Home: French by default', (await p.getAttribute('html', 'lang')) === 'fr' && (await p.getAttribute('html', 'dir')) === 'ltr');
  check('Home: light theme only, static background', (await p.getAttribute('html', 'data-theme')) === 'light' && await p.locator('canvas').count() === 0);
  check('Home: 3 department cards', await p.locator('.dept-card').count() === 3);
  check('Home: latest arrivals', await p.locator('.product-card').count() === 8);
  check('Menu: department tabs', (await p.locator('.top-nav a').allTextContents()).join('|') === 'Accueil|Vêtements|Électroménager|Accessoires|Neuf|Seconde main');
  check('Logo (SVG) in header', await p.locator('#header .brand svg.logo-mark').count() === 1);
  await p.goto(B + '#/shop'); await p.waitForTimeout(600);
  check('Shop: all 21 demo items', (await p.locator('.product-card').count()) === 21);
  await p.goto(B + '#/shop?department=fashion&condition=used'); await p.waitForTimeout(600);
  const usedTags = await p.locator('.product-card .tag').allTextContents();
  check('Shop: filter clothes + used', usedTags.length > 0 && usedTags.every(x => x.startsWith('Seconde main')), `${usedTags.length} items`);
  await p.goto(B + '#/shop?department=appliances&condition=used'); await p.waitForTimeout(600);
  check('Shop: used appliances are labelled "Occasion"', (await p.locator('.product-card .tag').allTextContents()).every(x => x.startsWith('Occasion')));
  await p.goto(B + '#/shop?department=accessories'); await p.waitForTimeout(600);
  check('Shop: Accessoires hides the Neuf/Occasion switch', !(await p.locator('.seg[aria-label="État"]').isVisible()));
  await p.goto(B + '#/shop?q=levi'); await p.waitForTimeout(600);
  check('Shop: search', (await p.locator('.product-card').count()) === 1);
  await p.goto(B + '#/shop?sort=price_asc'); await p.waitForTimeout(600);
  const prices = (await p.locator('.product-card .price').allTextContents()).map(x => parseFloat(x.replace(/[^\d,]/g, '').replace(',', '.')));
  check('Shop: sort by price', prices.every((v, i) => i === 0 || prices[i - 1] <= v));

  // product + cart + order
  await p.goto(B + '#/shop?department=fashion'); await p.waitForTimeout(600);
  await p.locator('.product-card', { hasText: 'Robe fluide' }).click(); await p.waitForTimeout(600);
  await p.click('#add'); await p.waitForTimeout(200);
  check('Product: size required before adding', (await p.locator('.toast').last().textContent()).includes('taille'));
  await p.locator('.size').first().click(); await p.click('#add'); await p.waitForTimeout(300);
  check('Cart badge updates', (await p.locator('.cart-btn .badge').textContent()) === '1');
  await p.goto(B + '#/cart'); await p.waitForTimeout(600);
  await p.locator('[data-inc]').click(); await p.waitForTimeout(500);
  check('Cart: quantity +', (await p.locator('.qty span').textContent()) === '2');
  await p.fill('[name=name]', 'Sami'); await p.fill('[name=phone]', '123'); await p.fill('[name=city]', 'Tunis'); await p.fill('[name=address]', 'Rue 1');
  await p.click('#checkout button[type=submit]'); await p.waitForTimeout(500);
  check('Checkout: invalid phone refused', (await p.locator('.form-error').textContent()).length > 0);
  await p.fill('[name=phone]', '+216 22 333 444'); await p.click('#checkout button[type=submit]'); await p.waitForTimeout(700);
  check('Checkout: order placed (cash on delivery)', (await p.locator('.empty.success').count()) === 1);

  // ---------- Arabic / RTL + mobile hamburger ----------
  const m = await mk({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.goto(B); await m.waitForTimeout(700);
  check('Mobile: hamburger shown', await m.locator('#menu-open').isVisible());
  await m.click('#menu-open'); await m.waitForTimeout(400);
  check('Mobile: drawer opens with tabs', await m.locator('#drawer.open .drawer-nav a').count() >= 7);
  await m.click('#lang-btn-2'); await m.waitForTimeout(700);
  check('Arabic switch → RTL', (await m.getAttribute('html', 'dir')) === 'rtl' && (await m.locator('.top-nav a').first().textContent()) === 'الرئيسية');
  await m.goto(B + '#/shop?department=appliances'); await m.waitForTimeout(700);
  check('Arabic: department and categories from the data', (await m.locator('.page-head h1').textContent()) === 'أجهزة كهرومنزلية' && (await m.locator('.chips .chip').first().textContent()) === 'المطبخ');

  // ---------- phones: no page may be wider than the screen (reported on iPhone) ----------
  const narrow = await mk({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const tooWide = [];
  for (const lang of ['fr', 'ar']) {
    await narrow.goto(B); await narrow.evaluate((l) => localStorage.setItem('chicora.lang', l), lang);
    for (const path of ['#/', '#/shop', '#/shop?condition=used', '#/shop?department=fashion', '#/shop?department=appliances&condition=used',
      '#/shop?department=accessories', '#/cart', '#/login']) {
      await narrow.goto(B + path); await narrow.reload(); await narrow.waitForTimeout(400);
      const w = await narrow.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      if (w[0] > w[1]) tooWide.push(`${lang} ${path} ${w[0]}px`);
    }
  }
  check('Phones (360px): no page wider than the screen, FR + AR', tooWide.length === 0, tooWide.join(', '));
  // phones: one "Filtres" button at the top opens a panel instead of the filter bar
  await narrow.evaluate(() => localStorage.setItem('chicora.lang', 'fr'));
  await narrow.goto(B + '#/shop?condition=used'); await narrow.reload(); await narrow.waitForTimeout(500);
  check('Phones: filter bar replaced by a "Filtres" button at the top (badge = active filters)',
    !(await narrow.locator('.filters-inline').isVisible()) && await narrow.locator('#fopen').isVisible()
    && (await narrow.locator('#fopen .badge-inline').textContent()) === '1');
  await narrow.click('#fopen'); await narrow.waitForTimeout(300);
  await narrow.locator('.sheet .opt', { hasText: 'Électroménager' }).click();
  await narrow.locator('.sheet .opt', { hasText: 'Cuisine' }).click();
  await narrow.click('#fform button[type=submit]'); await narrow.waitForTimeout(700);
  const fu = decodeURIComponent(narrow.url().split('#')[1]);
  check('Phones: panel applies department + condition + category',
    fu.includes('department=appliances') && fu.includes('condition=used') && fu.includes('category=kitchen')
    && (await narrow.locator('.product-card .tag').allTextContents()).every(x => x.startsWith('Occasion')), fu);
  await narrow.click('#fopen'); await narrow.waitForTimeout(300);
  await narrow.locator('.sheet .opt', { hasText: 'Accessoires' }).click();
  check('Phones: new-only department has no condition choice in the panel',
    (await narrow.locator('.sheet .opts legend').allTextContents()).every(x => x !== 'État'));
  await narrow.click('#fclear'); await narrow.waitForTimeout(600);
  check('Phones: "Effacer" clears every filter', narrow.url().endsWith('#/shop') && (await narrow.locator('#fopen .badge-inline').count()) === 0);

  // ---------- auth ----------
  await login(p, ADMIN, 'wrong-password-1');
  check('Login: wrong password refused', (await p.locator('.form-error').textContent()).includes('incorrect'));
  await login(p, ADMIN, PW);
  check('Login: superadmin reaches dashboard', (await p.locator('.bo-head h1').textContent()).startsWith('Bonjour'));
  const stats = await p.locator('.stat').count();
  check('Dashboard: tiles for orders, revenue, each department, low stock', stats === 6, `${stats} tiles`);

  // ---------- admins: create, suspend, reset ----------
  await p.goto(B + '#/admin/admins'); await p.waitForTimeout(700);
  await p.fill('#create [name=name]', 'Ana'); await p.fill('#create [name=email]', 'ana@chicora.tn'); await p.fill('#create [name=password]', 'short');
  await p.click('#create button[type=submit]'); await p.waitForTimeout(400);
  check('Admins: weak password refused', (await p.locator('#create .form-error').textContent()).length > 0);
  await p.fill('#create [name=password]', 'AnaPassw0rd11'); await p.click('#create button[type=submit]'); await p.waitForTimeout(800);
  check('Admins: create', await p.locator('tbody tr', { hasText: 'ana@chicora.tn' }).count() === 1);
  const ana = await mk({ viewport: { width: 1200, height: 800 } });
  await login(ana, 'ana@chicora.tn', 'AnaPassw0rd11');
  check('Admins: new admin can log in, no Admins menu', (await ana.locator('.bo-nav a', { hasText: 'Administrateurs' }).count()) === 0 && (await ana.locator('.bo-head').count()) === 1);
  p.once('dialog', d => d.accept());
  await p.locator('tbody tr', { hasText: 'ana@chicora.tn' }).locator('[data-suspend]').click(); await p.waitForTimeout(800);
  await ana.goto(B + '#/admin/dept/fashion'); await ana.waitForTimeout(800);
  check('Admins: suspend kicks the live session', ana.url().endsWith('#/login'));
  await login(ana, 'ana@chicora.tn', 'AnaPassw0rd11');
  check('Admins: suspended account cannot log in', (await ana.locator('.form-error').textContent()).includes('suspendu'));
  await p.locator('tbody tr', { hasText: 'ana@chicora.tn' }).locator('[data-activate]').click(); await p.waitForTimeout(800);
  await p.locator('tbody tr', { hasText: 'ana@chicora.tn' }).locator('[data-reset]').click(); await p.waitForTimeout(600);
  const link = await p.inputValue('#rdlg input');
  check('Admins: reset link generated', link.includes('#/reset-password?token='));
  await p.keyboard.press('Escape');
  await ana.goto(link.replace(/^https?:\/\/[^/]+\//, B)); await ana.waitForTimeout(700);
  await ana.fill('[name=password]', 'NewPassw0rd22'); await ana.fill('[name=confirm]', 'NewPassw0rd22'); await ana.click('#reset button[type=submit]'); await ana.waitForTimeout(700);
  await login(ana, 'ana@chicora.tn', 'NewPassw0rd22');
  check('Password reset link works (and new password logs in)', (await ana.locator('.bo-head').count()) === 1);
  await ana.goto(link.replace(/^https?:\/\/[^/]+\//, B)); await ana.waitForTimeout(700);
  check('Reset link is single-use', (await ana.locator('.auth-card').textContent()).includes('invalide'));

  // ---------- products: photo upload, sizes, brand combobox, new type ----------
  await p.goto(B + '#/admin/dept/fashion'); await p.waitForTimeout(700);
  await p.click('#new'); await p.waitForTimeout(600);
  await p.fill('[name=name_fr]', 'Baskets cuir'); await p.fill('[name=name_ar]', 'حذاء جلد'); await p.fill('[name=price]', '150');
  await p.selectOption('[name=kind]', 'shoes'); await p.waitForTimeout(150);
  await p.selectOption('#pshoe-from', '38'); await p.selectOption('#pshoe-to', '42');
  await p.locator('#pbrand').click(); await p.locator('.combo-list li', { hasText: /^Nike$/ }).click();
  await p.locator('#pbrand').click();
  check('Brand: list reopens fully after choosing', (await p.locator('.combo-list li[role=option]').count()) > 50);
  await p.locator('.combo-list li', { hasText: /^Adidas$/ }).click();
  await p.setInputFiles('#pfile', [PHOTO, PHOTO2]); await p.waitForTimeout(2000);
  check('Photos: two uploaded at once', (await p.locator('#pgallery .gallery-item').count()) === 2 && (await p.locator('#ppreview img').count()) === 1);
  const firstSrc = await p.locator('#pgallery .gallery-item img').first().getAttribute('src');
  await p.locator('#pgallery .gallery-item').nth(1).locator('[data-gmove="-1"]').click();
  check('Photos: reorder makes the second one the main photo', (await p.locator('#pgallery .gallery-item img').nth(1).getAttribute('src')) === firstSrc
    && (await p.locator('#pgallery .gallery-item.main .gallery-badge').count()) === 1);
  await p.click('#pform button[type=submit]'); await p.waitForTimeout(800);
  const all = (await (await p.request.get(B + 'api/products?department=fashion')).json()).products;
  const bk = all.find(x => x.name_fr === 'Baskets cuir');
  check('Product saved: shoe sizes 38→42, brand changed, photo', bk && bk.sizes.join(',') === '38,39,40,41,42' && bk.brand === 'Adidas' && bk.images.length === 2 && bk.image_url === bk.images[0] && bk.images[1] === firstSrc && bk.images.every(u => /^\/uploads\/.+\.webp$/.test(u)));
  const img = await p.request.get(B + bk.image_url.slice(1));
  check('Uploaded photo served as WebP', img.status() === 200 && img.headers()['content-type'] === 'image/webp');
  const shop = await mk({ viewport: { width: 1200, height: 900 } });
  await shop.goto(B + '#/product/' + bk.id); await shop.waitForTimeout(700);
  await shop.locator('.pd-thumb').nth(1).click();
  check('Product page: thumbnails switch the main photo', (await shop.locator('.pd-thumb').count()) === 2
    && (await shop.locator('#pd-main img').getAttribute('src')) === bk.images[1]);
  await p.click('#new'); await p.waitForTimeout(600);
  await p.click('#ptype-open'); await p.fill('#ptype-fr', 'Gilet'); await p.fill('#ptype-ar', 'صدرية'); await p.selectOption('#ptype-illu', 'jacket');
  await p.click('#ptype-save'); await p.waitForTimeout(600);
  check('New type created from the product form', (await p.locator('#pkind option:checked').textContent()) === 'Gilet');
  await p.fill('[name=name_fr]', 'Gilet laine'); await p.fill('[name=name_ar]', 'صدرية'); await p.fill('[name=price]', '60');
  await p.fill('#purl', 'https://example.com/gilet.jpg'); await p.press('#purl', 'Enter');
  check('Photos: image link added with Enter (form not submitted)', (await p.locator('#pgallery .gallery-item').count()) === 1 && (await p.locator('#pdlg[open]').count()) === 1);
  const letters = await p.locator('#psizes .size-chip').allTextContents();
  check('Letter sizes go from XXS to 5XL', letters.join() === 'XXS,XS,S,M,L,XL,XXL,3XL,4XL,5XL');
  await p.locator('.size-chip', { hasText: /^M$/ }).click();
  await p.locator('.size-chip', { hasText: /^5XL$/ }).click();
  await p.click('#psizes-sys [data-sys=eu]');
  const eu = await p.locator('#psizes .size-chip').allTextContents();
  await p.locator('.size-chip', { hasText: /^40$/ }).click();
  await p.click('#psizes-sys [data-sys=kids]');
  const kids = await p.locator('#psizes .size-chip').allTextContents();
  await p.locator('.size-chip', { hasText: /^6A$/ }).click();
  check('Size systems: EU 32–56 and kids 3M–16A, counts shown on the switch', eu[0] === '32' && eu.at(-1) === '56' && kids[0] === '3M' && kids.at(-1) === '16A'
    && (await p.locator('#psizes-sys [data-sys=letters]').textContent()).includes('(2)'));
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
  check('Phone: size switch fits the form (no sideways scroll)', await p.evaluate(() => {
    const d = document.querySelector('#pdlg'), s = document.querySelector('#psizes-sys');
    return d.scrollWidth <= d.clientWidth && s.scrollWidth <= s.clientWidth; }));
  await p.setViewportSize({ width: 1360, height: 1000 }); await p.waitForTimeout(200);
  await p.click('#pform button[type=submit]'); await p.waitForTimeout(800);
  const gl = (await (await p.request.get(B + 'api/products?department=fashion')).json()).products.find(x => x.name_fr === 'Gilet laine');
  check('Product with image link + custom type + sizes from all three systems', gl && gl.image_url === 'https://example.com/gilet.jpg' && gl.kind_label_fr === 'Gilet' && gl.sizes.join() === 'M,5XL,40,6A');
  await p.locator('tbody tr', { hasText: 'Gilet laine' }).locator('[data-edit]').click(); await p.waitForTimeout(600);
  check('Edit: sizes from every system stay ticked, none in "Autres tailles"', (await p.locator('#psizes input:checked').count()) === 2
    && (await p.inputValue('#psizes-extra')) === '');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  // edit + delete
  p.once('dialog', d => d.accept());
  await p.locator('tbody tr', { hasText: 'Gilet laine' }).locator('[data-del]').click(); await p.waitForTimeout(700);
  check('Product delete', (await p.locator('tbody tr', { hasText: 'Gilet laine' }).count()) === 0);

  // appliances form: warranty, no sizes; accessories: new only
  await p.goto(B + '#/admin/dept/appliances'); await p.waitForTimeout(700); await p.click('#new'); await p.waitForTimeout(500);
  check('Appliances form: warranty, no sizes, "Occasion"', (await p.locator('[name=warranty_months]').count()) === 1 && (await p.locator('.size-picker').count()) === 0 && (await p.locator('[name=condition] option').allTextContents()).includes('Occasion'));
  await p.keyboard.press('Escape');
  await p.goto(B + '#/admin/dept/accessories'); await p.waitForTimeout(700); await p.click('#new'); await p.waitForTimeout(500);
  check('Accessoires form: new only (no condition field)', (await p.locator('#pform select[name=condition]').count()) === 0 && (await p.locator('#pform .note').count()) === 1);
  await p.keyboard.press('Escape');

  // ---------- orders (reported: the admin could not find them on his phone) ----------
  await p.goto(B + '#/admin'); await p.waitForTimeout(700);
  check('Orders: dashboard tile and list show the order to process',
    (await p.locator('.stat-main .stat-value').textContent()) === '1' && (await p.locator('.mini-orders li').count()) === 1);
  await p.locator('.mini-orders a').click(); await p.waitForTimeout(700);
  const detail = await p.locator('#bo-main').textContent();
  check('Orders: detail page shows customer, phone, delivery address, items and total',
    detail.includes('Sami') && detail.includes('+216 22 333 444') && detail.includes('Rue 1') && detail.includes('Tunis')
    && (await p.locator('.order-items li').count()) === 1 && (await p.locator('a[href^="tel:"]').count()) === 1);
  for (const st of ['confirmed', 'preparing', 'handed_over']) {
    await p.selectOption('#oform [name=status]', st); await p.click('#oform button[type=submit]'); await p.waitForTimeout(500);
  }
  await p.selectOption('#oform [name=status]', 'tracking_available'); await p.click('#oform button[type=submit]'); await p.waitForTimeout(500);
  check('Orders: "Numéro de suivi disponible" needs a tracking number', (await p.locator('#oform .form-error').textContent()).includes('suivi'));
  await p.fill('#oform [name=carrier]', 'Aramex'); await p.fill('#oform [name=tracking_number]', 'TRK-778899');
  await p.click('#oform button[type=submit]'); await p.waitForTimeout(600);
  await p.selectOption('#oform [name=status]', 'in_delivery'); await p.click('#oform button[type=submit]'); await p.waitForTimeout(600);
  const ord = (await (await p.request.get(B + 'api/admin/orders?status=')).json()).orders[0];
  check('Orders: delivery steps recorded in the history (who + when), stock & price from server',
    ord.status === 'in_delivery' && ord.tracking_number === 'TRK-778899' && ord.total === 258
    && ord.history.map(h => h.status).join() === 'pending,confirmed,preparing,handed_over,tracking_available,in_delivery'
    && ord.history.slice(1).every(h => h.by));
  await p.goto(B + '#/admin/orders?q=333444'); await p.waitForTimeout(600);
  check('Orders: search by phone number finds the order', (await p.locator('.order-card').count()) === 1);
  const phoneAdmin = await mk({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await login(phoneAdmin, ADMIN, PW);
  await phoneAdmin.click('#bo-menu'); await phoneAdmin.waitForTimeout(300);
  check('Orders: on a phone, the backoffice menu shows "Commandes" with its label',
    await phoneAdmin.locator('.bo-nav a', { hasText: 'Commandes' }).isVisible());
  // the customer follows the order with its number and phone
  const buyer = await mk({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await buyer.goto(B + '#/suivi'); await buyer.waitForTimeout(400);
  await buyer.fill('#tform [name=number]', ord.number); await buyer.fill('#tform [name=phone]', '22 333 444');
  await buyer.click('#tform button[type=submit]'); await buyer.waitForTimeout(700);
  const tr = await buyer.locator('.track-result').textContent();
  check('Customer tracking: status + tracking number, no address', tr.includes('En cours de livraison') && tr.includes('TRK-778899') && !tr.includes('Rue 1'));

  // ---------- types & brands page ----------
  await p.goto(B + '#/admin/catalog?department=accessories'); await p.waitForTimeout(700);
  await p.fill('#bform [name=name]', 'Marque Test ' + Date.now()); await p.click('#bform button[type=submit]'); await p.waitForTimeout(800);
  check('Types & marques: brand added', (await p.locator('.toast', { hasText: 'Marque ajoutée' }).count()) === 1);

  // ---------- departments page ----------
  await p.goto(B + '#/admin/departments'); await p.waitForTimeout(700);
  await p.click('#dnew'); const f = p.locator('#dcreate');
  await f.locator('[name=name_fr]').fill('Sport'); await f.locator('[name=name_ar]').fill('رياضة');
  await f.locator('.icon-picks .pick[title=leaf]').click(); await f.locator('[name=category_fr]').fill('Fitness'); await f.locator('[name=category_ar]').fill('لياقة');
  await f.locator('button[type=submit]').click(); await p.waitForTimeout(1000);
  check('Departments: new tab created and in the shop menu', (await p.locator('.top-nav a', { hasText: 'Sport' }).count()) === 1 || (await p.locator('#header.nav-compact').count()) === 1);
  check('Departments: new tab in the backoffice menu', (await p.locator('.bo-nav a', { hasText: 'Sport' }).count()) === 1);
  p.once('dialog', d => d.accept());
  await p.locator('.dept-row', { hasText: 'Sport' }).locator('[data-del]').click(); await p.waitForTimeout(1000);
  check('Departments: empty tab deleted', (await p.locator('.dept-row', { hasText: 'Sport' }).count()) === 0);
  check('Departments: tab with items cannot be deleted', await p.locator('.dept-row', { hasText: 'Vêtements' }).locator('[data-del]').isDisabled());

  // ---------- account: change password ----------
  await p.goto(B + '#/admin/account'); await p.waitForTimeout(600);
  await p.fill('#pw [name=current]', PW); await p.fill('#pw [name=password]', PW2); await p.fill('#pw [name=confirm]', PW2);
  await p.click('#pw button[type=submit]'); await p.waitForTimeout(700);
  check('Account: change own password', (await p.locator('.toast', { hasText: 'Mot de passe modifié' }).count()) === 1);
  await p.click('#logout'); await p.waitForTimeout(600);
  await login(p, ADMIN, PW2);
  check('Logout + login with the new password', (await p.locator('.bo-head').count()) === 1);

  // ---------- security headers ----------
  const h = (await p.request.get(B + 'api/health')).headers();
  check('Security headers (CSP, X-Frame-Options, nosniff)', h['content-security-policy']?.includes("default-src 'self'") && h['x-frame-options'] === 'DENY' && h['x-content-type-options'] === 'nosniff');
  const csrf = await p.request.post(B + 'api/admin/products', { data: {} });
  check('CSRF guard: write without header refused', csrf.status() === 403);

  check('No JavaScript errors in any page', errs.length === 0, errs.slice(0, 3).join(' / '));
  console.log(results.join('\n'));
  const passed = results.filter(r => r.startsWith('PASS')).length;
  console.log(`\n${passed}/${results.length} passed`);
  await b.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(passed === results.length ? 0 : 1);
})().catch((e) => { console.error(results.join('\n')); console.error(e); process.exit(1); });
