---
id: overview
title: Visão Geral do MeetStack
description: Visão geral da plataforma MeetStack local-first e self-hosted para eventos ao vivo
category: getting-started
order: 1
locale: pt-BR
slug: overview
keywords: ["meetstack", "overview", "introducao", "local-first", "v0.2.0"]
audience: organizer, presenter, participant
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/overview.md
visibility: public
---

# Visão Geral do MeetStack

O **MeetStack** (`v0.2.0` — Foundation & Hardening, homologação local `GO WITH RESERVATIONS`, publicação pendente) é uma plataforma _local-first_ e self-hosted de operação e interação para eventos ao vivo. Ele conecta **organizador**, **apresentador** e **participante** em tempo real, sincronizando o **telão** do palco com smartphones sem exigir instalação de aplicativo.

## Papéis e Telas

- **Organizador**: prepara apresentações, sorteios, quizzes, nuvens de palavras e corridas de mascotes no workspace, gerencia módulos e configurações e abre sessões pelo Admin Center ou workspace.
- **Apresentador / Host**: usa o **Controle remoto** no celular para avançar slides, ativar Laser/Holofote/Blackout, abrir enquetes, moderar **Perguntas ao vivo** e publicar **Links & Materiais**.
- **Participante (Plateia)**: acessa via QR Code local ou link compartilhado para acompanhar slides, reagir, votar, enviar perguntas, responder quizzes, enviar palavras ou entrar em sorteios.
- **Telão**: exibido no projetor com alto contraste, tipografia legível à distância e pré-cache local de slides.

## Jornada de um Evento Real

1. **Preparação**: crie uma apresentação nativa ou Slidev, importe um **PDF/PPTX**, vincule **Google Apresentações** / **Canva** ou configure uma sessão de Quiz, Word Cloud, Sorteio ao vivo ou Mascot Racer.
2. **Abertura da sessão**: ao iniciar uma sessão ao vivo, o sistema gera um código de 6 caracteres e tokens de acesso.
3. **Compartilhamento**: o telão exibe o QR Code gerado localmente e o código da sala para entrada imediata pelo celular.
4. **Condução**: execute apresentações sincronizadas, Q&A, enquetes, quizzes com pódio 3D, nuvens de palavras moderadas, sorteios com CSPRNG ou corridas animadas de mascotes.
5. **Encerramento**: feche envios ou encerre a sessão pela tela de controle.

## Incluído no código atual

| Capacidade                                  | Status                                  | Condições e Notas                                                                                  | Guia                                                  |
| :------------------------------------------ | :-------------------------------------- | :------------------------------------------------------------------------------------------------- | :---------------------------------------------------- |
| **Apresentações ao vivo**                   | Disponível                              | Nativo, Slidev, PDF/PPTX, embeds externos; pré-cache offline no telão                              | [Apresentações ao vivo](?doc=live-presentations)      |
| **Perguntas ao vivo, Reações e Enquetes**   | Disponível                              | Moderação manual ou automática; sincronização em tempo real Socket.IO                              | [Apresentações ao vivo](?doc=live-presentations)      |
| **Sorteios ao vivo (Live Draw)**            | Disponível                              | Embaralhamento Fisher-Yates CSPRNG no servidor; revelação diferida                                 | [Sorteios ao vivo](?doc=live-raffle)                  |
| **Live Quiz**                               | Disponível                              | Cronômetro autoritativo, ranking em tempo real e pódio 3D                                          | [Live Quiz](?doc=live-quiz)                           |
| **Word Cloud**                              | Disponível                              | Submissões ao vivo, normalização Unicode, moderação e 6 modos de visualização                      | [Word Cloud](?doc=word-cloud)                         |
| **Mascot Racer**                            | Disponível                              | Corridas Three.js, 6 temas e mascotes PNG/WebP customizados                                        | [Mascot Racer](?doc=mascot-racer)                     |
| **Core (IAM, RBAC dinâmico, Settings 3.0)** | Disponível                              | Perfis dinâmicos e registro de permissões, Settings Registry, Feature Flags, Module Manager        | [IAM/RBAC](?doc=workspace-iam-rbac)                   |
| **Appearance 3.0 e Admin Center 4.0**       | Disponível no branch de desenvolvimento | Theme Studio, identidade visual institucional e administração de usuários/perfis/módulos/auditoria | [Configurações e Temas](?doc=settings-modules-themes) |
| **Documentation Portal**                    | Disponível                              | Guias PT-BR e EN gerados a partir de `docs/published/`                                             | [Arquitetura](?doc=architecture-overview)             |
| **CRM de Eventos**                          | Beta (desativado por padrão)            | Habilite via Module Manager / Feature Flags                                                        | [CRM de Eventos](?doc=crm-guide)                      |

## Diagrama de Arquitetura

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
