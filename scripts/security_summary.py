#!/usr/bin/env python3
"""Turns the security tool outputs into a Markdown summary (GitHub job summary) and
GitHub annotations, so results can be read without downloading artifacts.

    python scripts/security_summary.py code   # bandit.json, pip-audit.json, npm-audit.json, security-local.json
    python scripts/security_summary.py live   # security-live.json, zap/zap.json
"""
from __future__ import annotations

import json
import os
import sys


def load(path):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def note(title: str, lines: list[str], level: str = "notice") -> None:
    # Annotations go to stderr so stdout stays a clean Markdown summary.
    body = "%0A".join(x.replace("%", "%25").replace("\n", " ") for x in lines) or "-"
    print(f"::{level} title={title}::{body}", file=sys.stderr)


def checks(path: str, label: str) -> None:
    d = load(path)
    if not d:
        print(f"### {label}\n\nno results\n")
        note(label, ["no results"], "warning")
        return
    res = d["results"]
    failed = [r for r in res if not r["ok"]]
    print(f"### {label} — {len(res) - len(failed)}/{len(res)} passed ({d['target']})\n")
    print("| | Category | Check | Detail |\n|---|---|---|---|")
    for r in res:
        print(f"| {'✅' if r['ok'] else '❌'} | {r['category']} | {r['check']} | {r['detail'][:80].replace('|', '\\|')} |")
    print()
    # every result, one per line, so they can be read through the API without artifacts
    note(f"{label}: {len(res) - len(failed)}/{len(res)} passed ({d['when']})",
         [f"{'PASS' if r['ok'] else 'FAIL'} | {r['category']} | {r['check']} | {r['detail'][:160]}" for r in res],
         "error" if failed else "notice")


def code() -> None:
    b = load("bandit.json")
    if b is not None:
        issues = b.get("results", [])
        by = {s: sum(1 for i in issues if i["issue_severity"] == s) for s in ("HIGH", "MEDIUM", "LOW")}
        print(f"### Bandit (Python code) — {b['metrics']['_totals']['loc']} lines: "
              f"{by['HIGH']} high, {by['MEDIUM']} medium, {by['LOW']} low\n")
        note("Bandit", [f"{by['HIGH']} high, {by['MEDIUM']} medium, {by['LOW']} low"] +
             [f"{i['issue_severity']} {i['test_id']} {i['filename']}:{i['line_number']} {i['issue_text']}" for i in issues])
    p = load("pip-audit.json")
    if p is not None:
        vulns = [(d["name"], d["version"], v["id"], ",".join(v["fix_versions"]))
                 for d in p.get("dependencies", []) for v in d.get("vulns", [])]
        print(f"### pip-audit (Python dependencies) — {len(vulns)} known vulnerabilities\n")
        note("pip-audit", [f"{n} {v}: {i} (fix {f})" for n, v, i, f in vulns] or ["no known vulnerabilities"])
    n = load("npm-audit.json")
    if n is not None:
        meta = n.get("metadata", {}).get("vulnerabilities", {})
        total = meta.get("total", 0)
        print(f"### npm audit (frontend dependencies) — {total} vulnerabilities {meta}\n")
        note("npm audit", [f"{total} vulnerabilities {json.dumps(meta)}"])
    checks("security-local.json", "Attack tests (local server)")


def live() -> None:
    checks("security-live.json", "Attack tests (live Render site)")
    z = load("zap/zap.json")
    if not z:
        print("### OWASP ZAP\n\nno report\n")
        note("OWASP ZAP", ["no report"], "warning")
        return
    alerts = [a for site in z.get("site", []) for a in site.get("alerts", [])]
    names = {"3": "High", "2": "Medium", "1": "Low", "0": "Info"}
    counts = {v: sum(1 for a in alerts if names.get(str(a.get("riskcode"))) == v) for v in names.values()}
    print(f"### OWASP ZAP baseline — {counts}\n\n| Risk | Alert | Instances |\n|---|---|---|")
    for a in sorted(alerts, key=lambda a: -int(a.get("riskcode", 0))):
        print(f"| {names.get(str(a.get('riskcode')), '?')} | {a.get('alert')} | {a.get('count', len(a.get('instances', [])))} |")
    print()
    note(f"OWASP ZAP: {counts}", [f"{names.get(str(a.get('riskcode')))}: {a.get('alert')} "
                                  f"({a.get('count', len(a.get('instances', [])))}) e.g. "
                                  f"{(a.get('instances') or [{}])[0].get('uri', '')}" for a in alerts] or ["no alerts"])


if __name__ == "__main__":
    {"code": code, "live": live}[sys.argv[1]]()
    sys.stdout.flush()
    os._exit(0)
