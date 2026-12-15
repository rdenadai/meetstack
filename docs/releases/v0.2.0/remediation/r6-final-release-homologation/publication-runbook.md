# R6-J — Publication Runbook (NOT EXECUTED — R6-REL-006)

> **IMPORTANT:** This runbook is prepared strictly for maintainer execution **after** explicit publication authorization. **None** of these commands have been executed during R6.
>
> **Trigger Unambiguity (`.github/workflows/release.yml`):** `release.yml` triggers **exclusively** on SemVer tag push (`push: tags: ["v*.*.*"]`) or manual `workflow_dispatch` on `refs/heads/main`. Opening a PR or merging to `main` **never** auto-publishes a release.

## 9-Step Controlled Publication Procedure

1. **Push authorized branch (`release/v0.2.0`):**
   ```bash
   git status -sb
   git push -u origin release/v0.2.0
   ```
2. **Open Pull Request to `main` (does NOT trigger `release.yml`):**
   ```bash
   gh pr create --base main --head release/v0.2.0 --title "release: v0.2.0 — Foundation & Hardening"
   ```
3. **Wait for Remote CI (`ci.yml` including `e2e-validation` + `security.yml`) to pass on GitHub Actions.**
4. **Obtain Maintainer Approval** (including explicit sign-off on any residual upstream infra risk in `container-security-report.md`).
5. **Merge PR to `main`** (does NOT auto-publish).
6. **Verify Final Identity on `main`:**
   ```bash
   git checkout main && git pull origin main
   git rev-parse HEAD
   git show --stat HEAD
   ```
7. **Create & Push Official Tag `v0.2.0` (triggers `release.yml`):**
   ```bash
   git tag -a v0.2.0 -m "MeetStack v0.2.0 — Foundation & Hardening"
   git push origin v0.2.0
   ```
8. **Publication & Public Asset Attachment:**
   - Wait for `release.yml` (`verify-branch` -> `ci-gate` -> `publish-release`) to create GitHub Release `v0.2.0`.
   - Attach **ONLY** the reviewed public release artifacts from `/home/waltenne/.local/share/meetstack-r6-evidence/public-release-assets/` (`SHA256SUMS.txt` and CycloneDX/SPDX SBOMs linked to the published artifacts):
     ```bash
     gh release upload v0.2.0 /home/waltenne/.local/share/meetstack-r6-evidence/public-release-assets/*
     ```
   - **PROHIBITED:** Do **NOT** attach private Git/audit evidence tarballs (`meetstack-v0.2.0-r6-evidence.tar.gz` or `meetstack-v0.2.0-r6-closure-evidence.tar.gz`) to GitHub Releases.
9. **Verify Published Artifacts:**
   ```bash
   gh release view v0.2.0
   ```
   Verify tag SHA matches `main`, release notes match `CHANGELOG.md`, and uploaded SBOM/checksum assets match `SHA256SUMS.txt`.
