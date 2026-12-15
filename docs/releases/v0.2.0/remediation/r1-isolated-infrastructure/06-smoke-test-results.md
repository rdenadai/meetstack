# Smoke test results

- RustFS: `pnpm exec tsx scripts/storage-smoke.ts` passed upload, download, SHA256 verification, presigned URL generation, and deletion against bucket `r1-meetstack-validation`.
- Authentication: `node scripts/r1-auth-smoke.mjs` passed bootstrap (409 on repeat-safe run), login 200, identity 200, and logout 200.
- Playwright: `E2E_EXTERNAL_SERVERS=1 E2E_WEB_PORT=3100 E2E_API_PORT=3102 pnpm exec playwright test e2e/r1-infrastructure-smoke.spec.ts` passed 1/1.
