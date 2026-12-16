---
id: overview
title: MeetStack Overview
description: Overview of the MeetStack local-first, self-hosted live event platform
category: getting-started
order: 1
locale: en
slug: overview
keywords: ["meetstack", "overview", "introduction", "local-first", "v0.2.0"]
audience: organizer, presenter, participant
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/overview.md
visibility: public
---

# MeetStack Overview

**MeetStack** (`v0.2.0` — Foundation & Hardening, local homologation `GO WITH RESERVATIONS`, publication pending) is a _local-first_, self-hosted live event operation and interaction platform. It connects **organizer**, **presenter**, and **participant** in real time, synchronizing the stage projector with smartphones without requiring app installation.

## Roles and Views

- **Organizer**: prepares presentations, raffles, quizzes, word clouds, and mascot races from the workspace, manages modules and settings, and opens sessions from the Admin Center or workspace.
- **Presenter / Host**: uses the **Remote Control** on mobile to advance slides, toggle Laser/Spotlight/Blackout, open polls, moderate **Live Q&A**, and share **Links & Materials**.
- **Participant (Audience)**: joins via local QR Code or shared link to follow slides, react, vote, submit questions, answer quizzes, send words, or join draws.
- **Stage**: displayed on the projector with high contrast, distance-readable typography, and local slide pre-caching.

## Real Event Journey

1. **Preparation**: create a native or Slidev deck, import a **PDF/PPTX** file, link **Google Slides** / **Canva**, or configure a Quiz, Word Cloud, Live Draw, or Mascot Racer session.
2. **Session start**: starting a live session generates a 6-character room code and access tokens.
3. **Sharing**: the stage displays a locally generated QR Code and room code for instant mobile access.
4. **Live delivery**: run synchronized presentations, Q&A, polls, quizzes with 3D podium, moderated word clouds, CSPRNG prize draws, or animated mascot races.
5. **Closing**: close submissions or end the session from the control view.

## Included in the current codebase

| Capability                                 | Status                          | Conditions and Notes                                                                  | Guide                                             |
| :----------------------------------------- | :------------------------------ | :------------------------------------------------------------------------------------ | :------------------------------------------------ |
| **Live Presentations**                     | Available                       | Native, Slidev, PDF/PPTX, external embeds; offline stage pre-cache                    | [Live Presentations](?doc=live-presentations)     |
| **Live Q&A, Reactions & Polls**            | Available                       | Manual or automatic moderation; real-time Socket.IO sync                              | [Live Presentations](?doc=live-presentations)     |
| **Live Draw (Raffle)**                     | Available                       | Server-side CSPRNG Fisher-Yates shuffle; deferred reveal                              | [Live Raffle](?doc=live-raffle)                   |
| **Live Quiz**                              | Available                       | Authoritative timer, real-time leaderboard, 3D cinematic podium                       | [Live Quiz](?doc=live-quiz)                       |
| **Word Cloud**                             | Available                       | Live submissions, Unicode normalization, moderation, 6 visualization modes            | [Word Cloud](?doc=word-cloud)                     |
| **Mascot Racer**                           | Available                       | Three.js races, 6 themes, custom PNG/WebP mascots                                     | [Mascot Racer](?doc=mascot-racer)                 |
| **Core (IAM, dynamic RBAC, Settings 3.0)** | Available                       | Dynamic roles & permission registry, Settings Registry, Feature Flags, Module Manager | [IAM/RBAC](?doc=workspace-iam-rbac)               |
| **Appearance 3.0 & Admin Center 4.0**      | Available on development branch | Theme Studio, institutional visual identity, Users/Roles/Modules/Audit administration | [Settings & Themes](?doc=settings-modules-themes) |
| **Documentation Portal**                   | Available                       | PT-BR and EN guides generated from `docs/published/`                                  | [Architecture](?doc=architecture-overview)        |
| **Event CRM**                              | Beta (disabled by default)      | Enable via Module Manager / Feature Flags                                             | [Event CRM](?doc=crm-guide)                       |

## Architecture Diagram

```mermaid
flowchart LR
  Web["apps/web (React + Vite + Three.js)"] -->|REST /api| API["apps/api (Fastify)"]
  Web <-->|Socket.IO| API
  API --> Pres["modules/live-presentations"]
  API --> Raffle["modules/live-raffle"]
  API --> Inter["modules/live-interactions"]
  API --> Racer["modules/mascot-racer"]
  API --> CRM["modules/crm (Beta)"]
  API --> Core["packages/core"]
  Core --> PG[(PostgreSQL 16)]
  Core --> Redis[(Redis 7)]
  Core --> S3[(RustFS S3)]
```
