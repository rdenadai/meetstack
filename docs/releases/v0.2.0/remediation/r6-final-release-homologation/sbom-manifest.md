# R6-B — Full-Stack SBOM Manifest (All 6 Distribution Images)

CycloneDX (`*.cdx.json`) and SPDX (`*.spdx.json`) SBOMs were generated via Trivy `0.77.0` for **all 6 images** in the MeetStack `v0.2.0` distribution (2 MeetStack-owned images + 4 upstream infrastructure images).

## SHA-256 Checksums (`/tmp/meetstack-r6-evidence/closure/sbom/sbom-sha256.txt`)

```text
d7cdae240569fa8d48015ba18c5a62e2f9734f229ab698ebb90776886d89265b  cloudflared-2026.12.0.cdx.json
be14d522030b764610de26294a63f5f9f521f92d7e81fa8a373ee6aef5309ec8  cloudflared-2026.12.0.spdx.json
0012065990771f608b1b80b3bfe068e5aa86b98a1b8a3c168e0b1a345ac22cf0  meetstack-r6-api.cdx.json
039c1a3aa2e3fa4c73f945e9c245b24a04a3d85fa8f91eca92da98b7fe1a2def  meetstack-r6-api.spdx.json
63d7d880af3d7d25912b41170bf90579d0f6a8b96de2adea8b93356577977a9b  meetstack-r6-web.cdx.json
70469e4b7bbeee1eb4542e8f75b2ce5d31069c738405a296ea0b4e8e12685c1b  meetstack-r6-web.spdx.json
bbdbd58dc6b8e76ae3afeacfb4ac341994375f1fe88f3fdfb7903607814ad7a7  postgres-16-alpine.cdx.json
c44906cd32fc18fc063ac6dc5e05af441ce5c5f1ccc798ca1ccf116a01ce7596  postgres-16-alpine.spdx.json
313dd13bce2343b5ae1ab0ecd1b3579a9cc74b864ecefabb4b24948f0d7def70  redis-7-alpine.cdx.json
4a2d881db33c607b4efad4cc64c922123baf6e4b540c32128a0a3e84fd1bc4fe  redis-7-alpine.spdx.json
91be42ea68410e3a25d00ac649c090e812753f81814fe847d73462c3aedf1e03  rustfs-1.0.7.cdx.json
60266d042c8e49254fc0c5b91a25124a9faacf26005d46e535566d9958e7eb05  rustfs-1.0.7.spdx.json
```

## Public Release Asset Separation

- Public SBOMs and `SHA256SUMS.txt` are staged separately in `/home/waltenne/.local/share/meetstack-r6-evidence/public-release-assets/` for optional attachment to GitHub Releases after authorization.
- Private Git/audit evidence tarballs are **never** attached to GitHub Releases.
