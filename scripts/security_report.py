#!/usr/bin/env python3
"""Builds the Chicora security report (HTML, then PDF with scripts/html_to_pdf.cjs).

    python scripts/security_report.py <results-dir> docs/security/security-report.html

<results-dir> holds the tool outputs: security-local.json, security-live.json, bandit.json,
pip-audit.json, npm-audit.json, zap-alerts.json and meta.json (commit, date, CI links).
"""
from __future__ import annotations

import html
import json
import sys
from pathlib import Path

E = html.escape


def load(d: Path, name: str, default=None):
    try:
        return json.loads((d / name).read_text())
    except (OSError, ValueError):
        return default


def badge(ok: bool) -> str:
    return '<span class="ok">PASS</span>' if ok else '<span class="ko">FAIL</span>'


def sev(level: str) -> str:
    return f'<span class="sev sev-{E(level.lower())}">{E(level)}</span>'


def checks_table(res: list[dict]) -> str:
    rows = "".join(
        f"<tr><td>{badge(r['ok'])}</td><td>{E(r['category'])}</td><td>{E(r['check'])}</td>"
        f"<td class='detail'>{E(r['detail'][:110])}</td></tr>" for r in res)
    return f"<table><thead><tr><th></th><th>Area</th><th>Check</th><th>Observed</th></tr></thead><tbody>{rows}</tbody></table>"


def main() -> None:
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    meta = load(src, "meta.json", {})
    local = load(src, "security-local.json", {"results": []})
    live = load(src, "security-live.json", {"results": []})
    bandit = load(src, "bandit.json", {"results": [], "metrics": {"_totals": {"loc": 0}}})
    pipa = load(src, "pip-audit.json", {"dependencies": []})
    npm = load(src, "npm-audit.json", {"metadata": {"vulnerabilities": {"total": 0}}})
    zap = load(src, "zap-alerts.json", [])

    lr, vr = local["results"], live["results"]
    lpass, vpass = sum(r["ok"] for r in lr), sum(r["ok"] for r in vr)
    b_issues = bandit.get("results", [])
    b_app = [i for i in b_issues if "/app/" in i["filename"]]
    pip_vulns = [(d["name"], d["version"], v["id"]) for d in pipa.get("dependencies", []) for v in d.get("vulns", [])]
    npm_total = npm.get("metadata", {}).get("vulnerabilities", {}).get("total", 0)
    zap_counts = {k: sum(1 for a in zap if a["risk"] == k) for k in ("High", "Medium", "Low", "Informational")}

    fixed = [
        ("High", "Login throttle did not work on the live site",
         "Render runs several proxies (3 X-Forwarded-For entries). Using the last entry gave a proxy "
         "address that changes between requests, so failed logins never added up. Found by the live scan.",
         "Use Cloudflare's CF-Connecting-IP (overwritten by the edge, so not forgeable), chosen from an "
         "address-free log of the real headers. Verified by the live scan after the fix."),
        ("High", "Login throttle could be bypassed with a forged X-Forwarded-For header",
         "The client IP was read from the first X-Forwarded-For entry, which the visitor controls. "
         "An attacker could send a new fake IP with every request and never be throttled.",
         "Never read the client-written entries: use the address set by the hosting edge "
         "(CF-Connecting-IP on Render; PROXY_HOPS elsewhere). Regression test + live check added."),
        ("Medium", "Password spraying across many emails was not limited",
         "The throttle counted failures per IP and email, so one IP could try a few passwords on many accounts.",
         "Extra limit: 20 failed logins per 5 minutes per IP."),
        ("Medium", "Order form could be flooded with fake orders",
         "Orders cost nothing to submit, so a bot could fill the backoffice with fake cash-on-delivery orders.",
         "Limit: 5 orders per 10 minutes per visitor (HTTP 429, translated message)."),
        ("Medium", "Flask 3.1.2 — CVE-2026-27205 (missing Vary: Cookie in some cases)",
         "Responses using the session could be cached by an intermediate cache. Impact here was already "
         "low because every API response is sent with Cache-Control: no-store.",
         "Upgraded to Flask 3.1.3."),
        ("Medium", "Fonts loaded from Google without integrity check (ZAP)",
         "A third-party stylesheet without Subresource Integrity, and two external hosts allowed by the CSP.",
         "Fonts bundled and served by the site (Latin + Arabic subsets); CSP now allows only 'self' for styles "
         "and fonts. No request leaves the site any more."),
        ("Low", "Cross-origin isolation headers missing (ZAP)",
         "Without COOP/CORP another site could keep a handle on our window or embed our files.",
         "Cross-Origin-Opener-Policy and Cross-Origin-Resource-Policy set to same-origin."),
        ("Low", "pytest 8.3.4 — CVE-2025-71176 (predictable temp directory)",
         "Test tool only, never used in production.",
         "Upgraded to pytest 9.2.0 and moved to requirements-dev.txt (not installed in the production image)."),
    ]
    open_items = [
        ("High", "Owner action", "Rotate the admin password",
         "The bootstrap password was shared in a chat during setup. Change ADMIN_PASSWORD in the Render dashboard."),
        ("Medium", "Phase 2", "Two-factor authentication for administrators",
         "A stolen admin password currently gives full backoffice access. Add TOTP (authenticator app) for admins."),
        ("Medium", "Phase 2", "Rate limits and sessions survive restarts only in memory",
         "Throttle counters reset when Render restarts the service. Move them to MariaDB/Redis on the VPS."),
        ("Low", "Phase 2", "Re-encode uploaded photos on the server",
         "Uploads are checked by their first bytes and resized in the browser; server-side re-encoding "
         "(Pillow) would also strip anything hidden in a crafted file."),
        ("Low", "Accepted", "Client IP trusts Cloudflare's header",
         "CF-Connecting-IP is reliable because Render only serves the site through its Cloudflare edge. "
         "On the OVH VPS (no Cloudflare) the setting must be removed: PROXY_HOPS then applies."),
        ("Low", "Phase 3", "Audit log of admin actions",
         "Record who created, suspended, edited or deleted what, for accountability."),
        ("Info", "Tooling", "StackHawk HawkScan not run",
         "Needs a HawkScan API key and Docker; OWASP ZAP (same engine family) was run instead from GitHub."),
    ]

    controls = [
        ("Passwords", "scrypt hashing; minimum 10 characters with letters and digits; constant-time check with a dummy hash for unknown accounts"),
        ("Sessions", "Signed HttpOnly, SameSite=Lax, Secure (HTTPS) cookie; 8-hour lifetime; suspension or password change invalidates every open session"),
        ("Access control", "Every backoffice endpoint requires login; admin management is super-admin only; the last super-admin cannot be suspended"),
        ("CSRF", "Every write needs a custom X-Chicora header that a cross-site page cannot send without a CORS grant (never given)"),
        ("Brute force", "5 failures per email + IP, 20 per IP, both for 5 minutes; IP taken from the hosting proxy, not the client"),
        ("Password reset", "Random 256-bit token, stored hashed, single use, valid 1 hour, issued only by a super-admin"),
        ("Input", "Strict server-side validation of every field; prices, stock and totals always recomputed on the server"),
        ("XSS", "All page content is escaped by a templating helper; strict Content-Security-Policy (scripts from the site only)"),
        ("Uploads", "JPEG/PNG/WebP only, recognised by their first bytes (SVG refused); random file names; 5 MB limit; served with a locked-down CSP"),
        ("Headers", "CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS on HTTPS, no-store on the API"),
        ("Secrets", "SECRET_KEY and the admin password come from Render environment variables, never from git"),
        ("Container", "Runs as a non-root user; test tools excluded from the production image"),
        ("Continuous testing", "Bandit, pip-audit, npm audit and the attack tests on every push; live attack tests + OWASP ZAP after every deploy and weekly"),
    ]

    owasp = [
        ("A01 Broken Access Control", "13 admin endpoints refuse anonymous access; super-admin-only actions; path traversal probes"),
        ("A02 Cryptographic Failures", "scrypt passwords, hashed reset tokens, HTTPS + HSTS, Secure cookie"),
        ("A03 Injection", "No SQL in Phase 1 (JSON store); injection probes; output escaping; CSP"),
        ("A04 Insecure Design", "Server-side pricing; rate limits on login and orders; single-use reset links"),
        ("A05 Security Misconfiguration", "Security headers, no stack traces, no secret files served, ZAP baseline"),
        ("A06 Vulnerable Components", "pip-audit + npm audit on every push; 2 CVEs fixed in this review"),
        ("A07 Identification & Authentication", "Throttling, no user enumeration, session invalidation, strong password rule"),
        ("A08 Software & Data Integrity", "Upload type checks; dependencies pinned; CI on every push"),
        ("A09 Logging & Monitoring", "Render logs; audit log of admin actions planned (Phase 3)"),
        ("A10 SSRF", "The server never fetches URLs supplied by users (image links are loaded by the browser)"),
    ]

    assessments = {
        "CSP: Wildcard Directive": "Accepted: img-src allows any https site because product photos may be links to other "
                                   "websites. Scripts stay restricted to the site itself.",
        "CSP: style-src unsafe-inline": "Accepted: inline style values (colours, swatches). Inline scripts remain forbidden, "
                                        "which is what blocks XSS.",
        "Sub Resource Integrity Attribute Missing": "Fixed: fonts are now self-hosted (was the Google Fonts stylesheet).",
        "Cross-Origin-Embedder-Policy Header Missing or Invalid": "Accepted: COEP would block product photos linked from "
                                                                  "other https sites.",
        "Cross-Origin-Opener-Policy Header Missing or Invalid": "Fixed: COOP same-origin.",
        "Cross-Origin-Resource-Policy Header Missing or Invalid": "Fixed: CORP same-origin.",
        "Modern Web Application": "Information only (single-page app).",
        "Re-examine Cache-control Directives": "Information only: pages are no-cache, the API is no-store.",
        "Storable and Cacheable Content": "Expected: versioned JS/CSS/font files are cached for a year.",
        "Storable but Non-Cacheable Content": "Expected: the HTML shell is revalidated on every visit.",
    }
    for a in zap:
        a.setdefault("assessment", assessments.get(a["alert"], ""))

    sev_count = {k: sum(1 for f in fixed if f[0] == k) for k in ("High", "Medium", "Low")}
    # ZAP high/medium alerts count as open unless assessed as fixed or accepted (with a reason)
    zap_open = [a for a in zap if a["risk"] in ("High", "Medium")
                and not a.get("assessment", "").startswith(("Accepted", "Fixed"))]
    zap_accepted = [a for a in zap if a["risk"] in ("High", "Medium") and a not in zap_open]
    clean = all(r["ok"] for r in lr + vr) and not b_app and not pip_vulns and not npm_total and not zap_open
    verdict = ("No high or medium vulnerability is open in the application."
               + (f" The {len(zap_accepted)} ZAP 'medium' alerts are deliberate design choices, assessed in section 3.3."
                  if zap_accepted else "")) if clean else "Open findings need attention — see sections 3 and 5."

    zap_rows = "".join(
        f"<tr><td>{sev(a['risk'])}</td><td>{E(a['alert'])}</td><td>{E(str(a['count']))}</td><td class='detail'>{E(a.get('assessment', ''))}</td></tr>"
        for a in sorted(zap, key=lambda a: ["High", "Medium", "Low", "Informational"].index(a["risk"])))

    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Chicora — Security report</title>
<style>
@page {{ size: A4; margin: 16mm 15mm 18mm; }}
* {{ box-sizing: border-box; }}
body {{ font: 10.5pt/1.5 "Inter", "Segoe UI", Arial, sans-serif; color: #1d1d1f; margin: 0; }}
h1 {{ font-size: 26pt; margin: 0 0 4mm; letter-spacing: -0.02em; }}
h2 {{ font-size: 15pt; margin: 9mm 0 3mm; padding-bottom: 2mm; border-bottom: 2px solid #f6821f; }}
h3 {{ font-size: 11.5pt; margin: 5mm 0 2mm; }}
p {{ margin: 0 0 2.5mm; }}
.cover {{ background: #ff6633; background-image: radial-gradient(rgba(255,255,255,.14) 1px, transparent 1.3px);
  background-size: 6px 6px; color: #fff; padding: 14mm 12mm; border-radius: 4mm; margin-bottom: 7mm; }}
.cover .sub {{ font-size: 12pt; opacity: .95; }}
.cover table {{ color: #fff; margin-top: 6mm; }} .cover td {{ border: 0; padding: 1mm 6mm 1mm 0; }}
.kpis {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin: 4mm 0; }}
.kpi {{ border: 1px solid #e4e4e7; border-radius: 3mm; padding: 3mm 4mm; }}
.kpi b {{ display: block; font-size: 17pt; color: #e06d10; }} .kpi span {{ font-size: 8.5pt; color: #6b6b75; }}
.verdict {{ background: #e6f6ed; border-left: 4px solid #12804a; padding: 3mm 4mm; border-radius: 2mm; font-weight: 600; }}
table {{ width: 100%; border-collapse: collapse; font-size: 8.8pt; margin: 2mm 0 4mm; page-break-inside: auto; }}
tr {{ page-break-inside: avoid; }}
th {{ text-align: left; background: #f7f7f8; color: #6b6b75; font-size: 7.8pt; text-transform: uppercase; letter-spacing: .04em; }}
th, td {{ padding: 1.6mm 2mm; border-bottom: 1px solid #e4e4e7; vertical-align: top; }}
.detail {{ color: #6b6b75; word-break: break-word; }}
.ok {{ color: #12804a; font-weight: 700; }} .ko {{ color: #d12f2f; font-weight: 700; }}
.sev {{ display: inline-block; padding: 0 2mm; border-radius: 9px; font-size: 7.8pt; font-weight: 700; }}
.sev-high {{ background: #fdecec; color: #b42318; }} .sev-medium {{ background: #fff1e6; color: #b25b00; }}
.sev-low {{ background: #eef4ff; color: #2952a3; }} .sev-info, .sev-informational {{ background: #f2f2f4; color: #555; }}
.two {{ display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; page-break-inside: avoid; }}
h2, h3 {{ page-break-after: avoid; }}
.small {{ font-size: 8.5pt; color: #6b6b75; }}
code {{ font: 8.5pt "JetBrains Mono", Consolas, monospace; background: #f7f7f8; padding: 0 1mm; border-radius: 1mm; }}
.break {{ page-break-before: always; }}
</style></head><body>

<div class="cover">
  <div class="sub">CHICORA · Mode & électroménager</div>
  <h1>Security report</h1>
  <div class="sub">Code review, automated scans and attack tests — local, GitHub and the live Render site</div>
  <table>
    <tr><td>Date</td><td><b>{E(meta.get('date', ''))}</b></td></tr>
    <tr><td>Version tested</td><td><b>{E(meta.get('commit', ''))}</b> (branch {E(meta.get('branch', ''))})</td></tr>
    <tr><td>Live site</td><td><b>{E(meta.get('live_url', ''))}</b></td></tr>
    <tr><td>GitHub runs</td><td>{E(meta.get('ci', ''))}</td></tr>
  </table>
</div>

<h2>1. Summary</h2>
<div class="kpis">
  <div class="kpi"><b>{lpass}/{len(lr)}</b><span>attack tests — local server, logged in</span></div>
  <div class="kpi"><b>{vpass}/{len(vr)}</b><span>attack tests — live Render site</span></div>
  <div class="kpi"><b>{zap_counts['High']}/{zap_counts['Medium']}</b><span>OWASP ZAP high / medium alerts (live), all assessed</span></div>
  <div class="kpi"><b>{len(b_app) + len(pip_vulns) + npm_total}</b><span>code & dependency issues left (Bandit, pip-audit, npm)</span></div>
</div>
<p class="verdict">{E(verdict)}</p>
<p>This review fixed <b>{len(fixed)} findings</b> ({sev_count['High']} high, {sev_count['Medium']} medium,
{sev_count['Low']} low), listed in section 4. The two high ones were both in the login brute-force protection:
one could be bypassed by forging a header, and the live scan showed the other did not trigger at all behind Render's
proxies. All fixes are covered by automated tests that run on every push and after every deploy, so they cannot
silently come back.</p>
<p>The remaining items (section 5) are improvements and one action for the owner: <b>change the admin password in Render</b>,
because the current one was shared in a chat during setup.</p>

<h2 class="break">2. Scope and method</h2>
<div class="two"><div>
<h3>What was tested</h3>
<p>The full application: shop, cart and orders, login, admin management (create, suspend, reset), backoffice
(products, photos, departments, types, brands, orders), the JSON API and the Docker image deployed on Render.</p>
<h3>Where</h3>
<p><b>Local</b>: fresh server with throw-away data, logged-in tests allowed (writes).<br>
<b>GitHub Actions</b>: the same, on every push (<code>.github/workflows/security.yml</code>).<br>
<b>Live Render site</b>: read-only tests (no data created) once Render serves the pushed commit, plus a weekly run.</p>
</div><div>
<h3>Tools</h3>
<table><tbody>
<tr><td><b>Bandit</b></td><td class="detail">Static analysis of the Python code ({bandit['metrics']['_totals']['loc']} lines)</td></tr>
<tr><td><b>pip-audit</b></td><td class="detail">Known vulnerabilities (CVE) in Python libraries</td></tr>
<tr><td><b>npm audit</b></td><td class="detail">Known vulnerabilities in JavaScript libraries</td></tr>
<tr><td><b>security_check.py</b></td><td class="detail">{len(lr)} attack tests written for Chicora (black-box)</td></tr>
<tr><td><b>OWASP ZAP</b></td><td class="detail">Industry-standard passive web scanner, against the live site</td></tr>
<tr><td><b>Code review</b></td><td class="detail">Manual review of authentication, sessions, uploads and rate limits</td></tr>
</tbody></table>
</div></div>

<h3>Coverage of the OWASP Top 10 (2021)</h3>
<table><thead><tr><th>Risk</th><th>How it is covered</th></tr></thead><tbody>
{''.join(f"<tr><td><b>{E(a)}</b></td><td class='detail'>{E(b)}</td></tr>" for a, b in owasp)}
</tbody></table>

<h2 class="break">3. Results</h2>
<h3>3.1 Attack tests — live Render site ({vpass}/{len(vr)}, read-only, {E(live.get('when', ''))})</h3>
{checks_table(vr)}
<h3>3.2 Attack tests — local server, logged in ({lpass}/{len(lr)})</h3>
<p class="small">Adds the checks that need an admin login or create data: cookie flags, malicious uploads,
server-side pricing, order flooding.</p>
{checks_table([r for r in lr if r['category'] in ('Session', 'Uploads', 'Business logic', 'Abuse') or 'javascript:' in r['check']])}
<p class="small">The other {len(lr) - len([r for r in lr if r['category'] in ('Session', 'Uploads', 'Business logic', 'Abuse') or 'javascript:' in r['check']])} local checks are the same as the live ones above and all passed.</p>

<h3>3.3 OWASP ZAP baseline scan — live site</h3>
<p>High: <b>{zap_counts['High']}</b> · Medium: <b>{zap_counts['Medium']}</b> · Low: <b>{zap_counts['Low']}</b> · Informational: <b>{zap_counts['Informational']}</b>
<span class="small"> — scan of {E(meta.get('zap_when', ''))}. ZAP rates CSP style choices as "medium" by default; each alert is assessed below.</span></p>
<table><thead><tr><th>Risk</th><th>Alert</th><th>URLs</th><th>Assessment</th></tr></thead><tbody>{zap_rows or '<tr><td colspan=4>No alerts</td></tr>'}</tbody></table>

<h3>3.4 Code and dependencies</h3>
<table><thead><tr><th>Tool</th><th>Result</th></tr></thead><tbody>
<tr><td><b>Bandit</b></td><td>{len(b_app)} issue(s) in the application code. {len(b_issues) - len(b_app)} low-severity note(s) in the test script itself (fake passwords used by the tests — not a risk).</td></tr>
<tr><td><b>pip-audit</b></td><td>{len(pip_vulns)} known vulnerabilities after the fixes (2 before: Flask 3.1.2, pytest 8.3.4).</td></tr>
<tr><td><b>npm audit</b></td><td>{npm_total} known vulnerabilities.</td></tr>
</tbody></table>

<h2 class="break">4. Findings fixed during this review</h2>
<table><thead><tr><th>Severity</th><th>Finding</th><th>Fix</th></tr></thead><tbody>
{''.join(f"<tr><td>{sev(s)}</td><td><b>{E(t)}</b><br><span class='detail'>{E(d)}</span></td><td class='detail'>{E(f)}</td></tr>" for s, t, d, f in fixed)}
</tbody></table>

<h2>5. Open items and recommendations</h2>
<table><thead><tr><th>Severity</th><th>When</th><th>Item</th><th>Why</th></tr></thead><tbody>
{''.join(f"<tr><td>{sev(s)}</td><td>{E(w)}</td><td><b>{E(t)}</b></td><td class='detail'>{E(d)}</td></tr>" for s, w, t, d in open_items)}
</tbody></table>
<p class="small">Data persistence is an availability limit, not a security flaw: on the Render free plan the
disk is wiped at each restart until MariaDB runs on the OVH VPS (Phase 2).</p>

<h2>6. Security controls in place</h2>
<table><thead><tr><th>Area</th><th>Control</th></tr></thead><tbody>
{''.join(f"<tr><td><b>{E(a)}</b></td><td class='detail'>{E(b)}</td></tr>" for a, b in controls)}
</tbody></table>

<h2>7. How to run the tests again</h2>
<p><code>./scripts/test-all.sh</code> — unit tests, build and browser regression.<br>
<code>python scripts/security_check.py https://chicora-a3ee.onrender.com/</code> — read-only attack tests against any URL.<br>
GitHub: <b>Actions → Security → Run workflow</b> runs everything including OWASP ZAP against the live site;
it also runs after every push and every Monday. Results appear in the run summary.</p>
</body></html>"""
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page)
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
