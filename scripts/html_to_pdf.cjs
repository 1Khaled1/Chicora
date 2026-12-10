// Prints an HTML file to an A4 PDF with Chromium (Playwright).
//   node scripts/html_to_pdf.cjs docs/security/security-report.html docs/security/security-report.pdf
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const [src, out] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + path.resolve(src), { waitUntil: 'load' });
  await page.pdf({
    path: out, format: 'A4', printBackground: true, preferCSSPageSize: true,
    displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font:8px Arial;color:#888;width:100%;padding:0 15mm;display:flex;justify-content:space-between"><span>Chicora — Security report</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
  });
  await browser.close();
  console.log('wrote ' + out);
})();
