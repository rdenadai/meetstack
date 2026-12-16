---
id: capacity-and-limitations
title: "Capacity and Limitations — MeetStack v0.2.0"
description: "Explicit declaration of capacity limits, performance benchmarks and homologation status."
category: infrastructure
order: 5
locale: en
slug: capacity-and-limitations
keywords: ["capacity-and-limitations", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/capacity-and-limitations.md
visibility: public
---

# Capacity and Limitations — MeetStack v0.2.0

Explicit declaration of validated capacity, performance evidence, and known limitations.

## Homologation Status

- **Validated capacity:** 100 concurrent participants in a mixed workload across the five live modules during the R5 soak test.
- **Not validated:** 500 concurrent participants (500-VU). Do not claim guaranteed 500-participant capacity; any extrapolation requires a new homologation campaign on the target hardware and topology.
- **Release status:** `v0.2.0` is a locally homologated candidate with verdict **GO WITH RESERVATIONS**, not published.

## R5 Soak Evidence (100 Participants)

Results recorded for the homologated candidate:

| Metric                        | Result        |
| :---------------------------- | :------------ |
| Effective steady-state window | 120 minutes   |
| Concurrent participants       | 100           |
| Total HTTP operations         | 44,644        |
| Errors                        | 0             |
| HTTP p95 latency              | 89.37 ms      |
| Realtime delivery             | 9,440 / 9,440 |
| Post-warmup API memory growth | +15.85%       |

Workload was distributed across Live Quiz, Word Cloud, Live Raffle, Mascot Racer, and Core sessions. These figures describe the R5 reference environment and must not be reused as proof for modified code or different hardware.

## Known Limitations

- **Single-instance API:** horizontal API replicas are not supported in the validated architecture.
- **Backup/restore quiescence:** consistent backups require stopping writes or a maintenance window across PostgreSQL, S3/RustFS, and JSON stores.
- **No distributed transactions** spanning PostgreSQL, RustFS/S3, and local JSON stores.
- **External dependencies:** Google Slides/Canva embeds, external S3, and Cloudflare Tunnel depend on third-party/internet availability. Offline mode covers the StageView deck cache and timer continuity, not realtime audience interaction.
- **Release reservations:** residual upstream `cloudflared` base-image risk, pre-IAM fixture debt in `apps/api/test/presentation-import.test.ts`, and pending remote GitHub Actions execution remain recorded in the release notes.
- **Streaming/scale-out features** (multi-region replication, horizontal scaling) are not part of `v0.2.0`.

## Operational Recommendations

- For events up to 100 participants, use a recent laptop/server on the venue LAN with Docker Compose in local-first mode and validate the network/QR access in advance.
- For larger events above the validated envelope, plan a dedicated capacity test and architecture review before committing to numbers.
- Monitor API `/health`, container health (`make infra-status`), latency, error rate, and storage/PostgreSQL health during events.
