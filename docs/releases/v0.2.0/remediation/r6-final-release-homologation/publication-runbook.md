# R6-J — Publication Runbook (NOT EXECUTED)

> **IMPORTANT:** This runbook is prepared for maintainer execution **after** explicit publication authorization. None of these commands were executed during R6.

1. Verify homologated commit and clean working tree on `release/v0.2.0`:
   ```bash
   git status -sb
   git log --oneline -n 12
   ```
2. Push `release/v0.2.0` to `origin` and open PR to `main`:
   ```bash
   git push -u origin release/v0.2.0
   gh pr create --base main --head release/v0.2.0 --title "release: v0.2.0 — Foundation & Hardening"
   ```
3. Wait for remote GitHub Actions CI (`ci.yml` + `security.yml`) to pass on the PR, obtain maintainer approval, and merge to `main`.
4. Verify the merged `main` commit, create and push the official `v0.2.0` tag (or let `release.yml` trigger on `main` push):
   ```bash
   git checkout main && git pull origin main
   git tag -a v0.2.0 -m "MeetStack v0.2.0 — Foundation & Hardening"
   git push origin v0.2.0
   ```
5. Attach `SHA256SUMS.txt` and CycloneDX/SPDX SBOMs from `/home/waltenne/.local/share/meetstack-r6-evidence/meetstack-v0.2.0-r6-evidence.tar.gz` to the GitHub Release.
