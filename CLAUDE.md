# Working on Chicora

- Read VISION.md first. Its principles (P1–P8) are fixed.
- Every change updates VISION.md in the same commit: tick the roadmap, add a Journal line, log new decisions.
- Every UI string goes in both `frontend/src/i18n/fr.ts` and `ar.ts`. Use logical CSS properties (RTL).
- Routes use the `Store` interface only, never a file or DB driver directly.
- Before committing: `./scripts/test-all.sh` (backend tests, frontend build, browser regression). Add an e2e check in `tests/e2e/regression.cjs` for every new feature.
