# R6-B — Container Security, Secrets, Hardening & SBOM

## Trivy `0.77.0` CVE & Secret Scans (Final RC Images)

- **`meetstack-r6-api:0.2.0-rc`** (`5db6605fe35d`): **0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW, 0 Secrets**
- **`meetstack-r6-web:0.2.0-rc`** (`fc652f68d67b`): **0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW, 0 Secrets**
- **Repository secret scan (`trivy fs --scanners secret`)**: **0 Secrets**

## Upstream Infrastructure Images

- `postgres:16-alpine` (`aa6cb33cf4c1`): 1 CRITICAL (`CVE-2025-68121` in `usr/local/bin/gosu` stdlib), 58 HIGH (internal Docker network only, not exposed publicly).
- `redis:7-alpine` (`7f7d30b7fdd0`): 0 CRITICAL, 7 HIGH (internal Docker network only).
- `rustfs/rustfs:1.0.6` (`ee717072290b`): 0 CRITICAL, 7 HIGH.
- `cloudflare/cloudflared:2026.10.2` (`0e56c13c7058`): 0 CRITICAL, 9 HIGH (optional tunnel profile).

## SBOMs Generated

- `/tmp/meetstack-r6-evidence/sbom/meetstack-r6-api.cdx.json` (CycloneDX)
- `/tmp/meetstack-r6-evidence/sbom/meetstack-r6-api.spdx.json` (SPDX)
- `/tmp/meetstack-r6-evidence/sbom/meetstack-r6-web.cdx.json` (CycloneDX)
- `/tmp/meetstack-r6-evidence/sbom/meetstack-r6-web.spdx.json` (SPDX)
  All verified in `/tmp/meetstack-r6-evidence/build/SHA256SUMS.txt`.

## Container Hardening & License Compliance (`Rover-R6-Sec`)

- API runs as non-root `nodejs` (`uid 1001`); Web runs as non-root `nginx` (`nginx-unprivileged:alpine`).
- Root `LICENSE` is MIT and consistent with `package.json`.
