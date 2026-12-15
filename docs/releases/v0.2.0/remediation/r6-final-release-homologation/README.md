# R6 — Final Release Homologation (`v0.2.0`)

- **Release:** `v0.2.0` — Foundation & Hardening
- **Local Branch:** `release/v0.2.0`
- **Maintainer Authorization:** Explicit R6 authorization (no push, no merge to `main`, no tag, no publish)
- **Main Installation:** Preserved untouched (`meetstack-api`, `meetstack-web`, `meetstack-postgres`, `meetstack-redis`, `meetstack-rustfs`, `meetstack-tunnel`)

## Index

- `inherited-reservations.md` — Closure of R1–R5 & R3-RES-001..006 / R6-EVID-001..008
- `container-security-report.md` — Trivy `0.77.0` CVE & secret scans + container hardening
- `sbom-manifest.md` — CycloneDX & SPDX SBOMs for RC images
- `git-consolidation.md` — `release/v0.2.0` commit consolidation & safety snapshot
- `versioning-report.md` — `0.2.0` version bump & historical `0.1.2` preservation
- `reproducible-build-report.md` — Clean checkout build & `artifact-manifest.json`
- `clean-installation-report.md` — Isolated `meetstack-r6` clean install
- `upgrade-and-rollback-report.md` — `v0.1.2 → v0.2.0` upgrade & controlled rollback
- `ci-cd-validation.md` — `actionlint` & GitHub Actions supply-chain review
- `quality-gates.md` — 8 official quality gates + Campaigns A/B
- `independent-audit.md` — OpenCode `FREE_ONLY` (`Bit-R6-Audit`) & Claude (`Rover-R6-Sec`)
- `publication-runbook.md` — Post-authorization publication steps (NOT executed)
- `final-decision.md` — Official R6 verdict & 43-row matrix
