---
id: release-notes-v0.1.0
title: "Release Notes — v0.1.0"
description: "Notas de lançamento da v0.1.0 — Live Engagement Foundation (Publicado)."
category: whats-new
order: 2
locale: pt-BR
slug: release-notes-v0.1.0
keywords: ["release-notes-v0.1.0", "meetstack", "v0.1.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.1.0
lastUpdated: 2026-12-08
sourcePath: docs/published/pt-BR/release-notes-v0.1.0.md
visibility: public
---

# Release Notes — v0.1.0

**Data**: 8 de dezembro de 2026  
**Status**: Estável  
**Publicação**: Publicado

O MeetStack `v0.1.0` inaugurou a **Camada 1 — Engajamento ao Vivo** com foco em eventos presenciais, meetups e workshops _local-first_.

## Módulos Incluídos

- **Live Presentations**: apresentações nativas, Slidev, importação PDF/PPTX, embeds externos, controle remoto com notas privadas, Q&A, enquetes e cache offline no telão.
- **Live Draw (Raffle)**: sorteios em tempo real via QR Code com embaralhamento criptográfico CSPRNG no servidor e revelação diferida.
- **Live Quiz**: quizzes competitivos com cronômetro autoritativo, ranking ao vivo e pódio 3D cinematográfico.
- **Word Cloud**: normalização em tempo real, moderação e 4 visualizações (Classic, Bubble, Animated Bar, Ranking).
- **Mascot Racer**: corridas gamificadas em Three.js com 6 temas, mascotes customizados e definição autoritativa de ganhadores.
- **Event CRM (Beta)**: módulo incluído atrás de feature flag, desativado por padrão.

## Infraestrutura e Operação

- **Module Management & Feature Flags**: modos de disponibilidade em runtime (`ENABLED`, `INTERNAL`, `MAINTENANCE`, `DISABLED`).
- **Settings Experience 2.0**: preferências por escopo, temas claro/escuro, densidade, acessibilidade e i18n (`pt-BR` / `en`).
- **Infraestrutura Híbrida Local-First**: perfis independentes para PostgreSQL 16, Redis 7, RustFS (S3) e Cloudflare Tunnel.

## Overall Verdict

> [!NOTE]
> **Publicado — Foundation Baseline (`v0.1.0`)**  
> Release inicial da plataforma MeetStack Event OS, estabelecendo os 5 módulos de engajamento ao vivo e a arquitetura modular _local-first_.
