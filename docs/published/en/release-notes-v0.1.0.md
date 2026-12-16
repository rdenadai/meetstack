---
id: release-notes-v0.1.0
title: "Release Notes — v0.1.0"
description: "Release notes for v0.1.0 — Live Engagement Foundation (Published)."
category: whats-new
order: 2
locale: en
slug: release-notes-v0.1.0
keywords: ["release-notes-v0.1.0", "meetstack", "v0.1.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.1.0
lastUpdated: 2026-12-08
sourcePath: docs/published/en/release-notes-v0.1.0.md
visibility: public
---

# Release Notes — v0.1.0

**Date**: December 8, 2026  
**Status**: Stable  
**Publication**: Published

MeetStack `v0.1.0` introduced **Layer 1 — Live Engagement** for _local-first_ live events, meetups, and workshops.

## Included Modules

- **Live Presentations**: native decks, Slidev, PDF/PPTX import, external embeds, mobile remote with private notes, Q&A, polls, and offline stage cache.
- **Live Draw (Raffle)**: real-time QR Code entry with server-side CSPRNG shuffling and deferred reveal.
- **Live Quiz**: competitive quizzes with authoritative server timers, live leaderboard, and 3D cinematic podium.
- **Word Cloud**: real-time normalization, moderation, and 4 visualizations (Classic, Bubble, Animated Bar, Ranking).
- **Mascot Racer**: gamified Three.js races with 6 themes, custom mascots, and authoritative winner selection.
- **Event CRM (Beta)**: included behind a feature flag, disabled by default.

## Infrastructure and Operations

- **Module Management & Feature Flags**: runtime availability modes (`ENABLED`, `INTERNAL`, `MAINTENANCE`, `DISABLED`).
- **Settings Experience 2.0**: scoped preferences, light/dark themes, density, accessibility, and i18n (`pt-BR` / `en`).
- **Local-First Hybrid Infrastructure**: independent profiles for PostgreSQL 16, Redis 7, RustFS (S3), and Cloudflare Tunnel.

## Overall Verdict

> [!NOTE]
> **Published — Foundation Baseline (`v0.1.0`)**  
> Initial release of the MeetStack Event OS platform, establishing the 5 live engagement modules and modular _local-first_ architecture.
