---
id: architecture-overview
title: Arquitetura
description: Monorepo modular, contratos tipados, realtime via Socket.IO e adaptadores híbridos de persistência
category: infrastructure
order: 1
locale: pt-BR
slug: architecture-overview
keywords:
  ["arquitetura", "monorepo", "contratos", "realtime", "socketio", "core"]
audience: developer, operator
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/architecture-overview.md
visibility: public
---

# Arquitetura

O MeetStack é um monorepo modular onde o frontend React consome contratos tipados e se comunica com a API Fastify via REST e Socket.IO.

## Componentes do Sistema

| Componente                | Responsabilidade                                                                                       | Onde fica no repositório     |
| :------------------------ | :----------------------------------------------------------------------------------------------------- | :--------------------------- |
| **Interface Web**         | Workspace, Telão, Controle Remoto, Plateia, Admin Center, Documentation Portal, Settings e i18n        | `apps/web`                   |
| **API & Tempo Real**      | Rotas REST, autenticação de sessão/admin, guards de RBAC/feature e gateway Socket.IO                   | `apps/api`                   |
| **Apresentações ao vivo** | Motor de slides (Nativo/Slidev/PDF/PPTX), Q&A, enquetes, reações e links                               | `modules/live-presentations` |
| **Sorteios ao vivo**      | Motor de sorteio CSPRNG com embaralhamento Fisher-Yates e revelação diferida                           | `modules/live-raffle`        |
| **Interações ao vivo**    | Live Quiz (cronômetro autoritativo, pódio 3D) e Word Cloud (6 visualizações)                           | `modules/live-interactions`  |
| **Mascot Racer**          | Corridas gamificadas em Three.js com definição autoritativa de ganhadores                              | `modules/mascot-racer`       |
| **CRM de Eventos (Beta)** | Contatos, organizações, patrocínios, atividades e entregas (desativado por padrão)                     | `modules/crm`                |
| **Core**                  | Registro de módulos, IAM/RBAC, Settings Registry, Feature Flags, Drizzle/Postgres, Redis, S3 e sessões | `packages/core`              |
| **Contratos**             | Schemas Zod compartilhados entre frontend e backend                                                    | `packages/contracts`         |
| **UI Compartilhada**      | Componentes base, QR Code, cascas de engajamento e renderizador Markdown                               | `packages/ui`                |
| **Cliente Realtime**      | Abstração de conexão e eventos Socket.IO                                                               | `packages/realtime`          |

## 1. Componentes do Sistema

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

O `apps/web` centraliza workspace, organizador, apresentador, telão, plateia, administração e documentação, servidos pelo Nginx com proxy reverso para `/api` e `/socket.io` no `apps/api`. Os módulos de domínio mantêm isolamento horizontal e compartilham contratos tipados via `packages/contracts` e serviços centrais via `packages/core`. Sessões IAM, RBAC dinâmico, stores JSON dinâmicos de configuração e validação de ambiente são aplicados pela API.

## 2. Sincronização da Apresentação ao Vivo

```mermaid
sequenceDiagram
  participant R as Controle Remoto
  participant A as API / Socket.IO
  participant S as Telão (Stage)
  participant P as Plateia (Mobile)
  R->>A: POST /navigate (slideIndex, hostToken)
  A->>A: Valida token e persiste estado
  A-->>S: presentation:state (slideIndex confirmado)
  A-->>P: presentation:state (slideIndex confirmado)
  Note over S,P: Na reconexão, GET /state recupera o slide atual
```

O **Controle remoto** envia o comando autenticado com `hostToken` para a **API**, que valida a permissão, atualiza o estado da sessão e transmite o novo índice confirmado para o **Telão** e a **Plateia**. Em caso de recarga ou queda de rede, o cliente consulta o snapshot REST para recuperar a posição exata do slide.

## 3. Perguntas ao Vivo (Q&A)

```mermaid
sequenceDiagram
  participant P as Plateia (Mobile)
  participant A as API / Service
  participant R as Controle Remoto
  participant S as Telão (Stage)
  P->>A: POST /qa/questions (texto, autor, cid)
  A-->>R: qa_updated (fila privada + pendentes)
  R->>A: POST /qa/highlight (questionId, hostToken)
  A-->>S: qa_updated (highlightedQuestion)
  A-->>P: qa_updated (publicQuestions)
  P->>A: POST /qa/react (questionId, emoji)
  A-->>S: qa_reaction (contadores atualizados)
```

As perguntas enviadas pela **Plateia** entram como `pending` no modo com moderação (visíveis apenas na fila privada do **Controle remoto**) ou `approved` no modo automático. Apenas perguntas publicadas e o destaque ativo são expostos às telas públicas, e as reações são vinculadas ao `questionId` em discussão.

## 4. Sorteio ao Vivo

```mermaid
sequenceDiagram
  participant P as Plateia (Mobile)
  participant A as API / Service
  participant S as Telão (Stage)
  P->>A: POST /raffle/:code/join (nome)
  A-->>S: Lista de participantes atualizada
  S->>A: POST /raffle/:code/draw (winnersCount, hostToken)
  A->>A: Fisher-Yates criptográfico no servidor
  A-->>S: Contagem regressiva + ganhadores
  A-->>P: Status individual (ganhador ou participante)
```

Os participantes acessam o sorteio por QR Code ou link e se inscrevem com o próprio nome. Ao acionar o sorteio, o servidor executa o embaralhamento **Fisher-Yates**, confirma os ganhadores e transmite o resultado para o **Telão** e para os dispositivos da **Plateia**.
