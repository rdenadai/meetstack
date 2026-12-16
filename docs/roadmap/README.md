# MeetStack Roadmap

Este é o roadmap oficial e único do MeetStack. Os estados distinguem o que está publicado, homologado localmente, em desenvolvimento, planejado ou bloqueado. Funcionalidades planejadas não são apresentadas como disponíveis.

## Status atual

| Ciclo                             | Estado                                                                | Referência                                                                |
| :-------------------------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------------ |
| `v0.1.0` — Live Engagement        | Publicado (tag `v0.1.0`)                                              | [Changelog](../../CHANGELOG.md)                                           |
| `v0.1.1` — Dependency fixes       | Publicado (tag `v0.1.1`)                                              | [Changelog](../../CHANGELOG.md)                                           |
| `v0.1.2` — Toolchain/governança   | Publicado (tag `v0.1.2`)                                              | [Changelog](../../CHANGELOG.md)                                           |
| `v0.2.0` — Foundation & Hardening | Homologado localmente (**GO WITH RESERVATIONS**); publicação pendente | [Release notes](../releases/v0.2.0/RELEASE_NOTES.md)                      |
| Branch `feat/settings-admin-3.0`  | Em desenvolvimento local, não publicado                               | [Evidências de Appearance 3.0](../engineering/appearance-3.0-evidence.md) |
| Camada 2+ — Event OS              | Parcialmente iniciado / planejado                                     | Este roadmap                                                              |

## Implementado

### `v0.1.x` — Live Engagement Foundation (publicado)

- **Live Presentations**: decks nativos, Slidev, PDF/PPTX, embeds externos, palco offline, controle remoto com notas privadas, Q&A, enquetes, reações e links.
- **Live Raffle (Live Draw)**: sorteios com CSPRNG no servidor, revelação diferida, entrada por QR Code e histórico de rodadas.
- **Live Quiz**: cronômetro autoritativo no servidor, pontuação, ranking ao vivo e pódio cinematográfico 3D.
- **Word Cloud**: coleta em tempo real, normalização Unicode, moderação, fusão de termos e layout dinâmico.
- **Mascot Racer**: corridas gamificadas em Three.js/Canvas 2D, mascotes nativos e personalizados, temas e seleção autoritativa de vencedores.
- **MeetStack Core**: Module Manager, Feature Flags, Settings 2.0, i18n `pt-BR`/`en` e infraestrutura local-first híbrida (PostgreSQL 16, Redis 7, RustFS/S3, Cloudflare Tunnel opcional).
- **Event CRM (Beta)**: módulo `crm` incluído, desativado por padrão via Feature Flag / Module Manager.

### `v0.2.0` — Foundation & Hardening (homologado localmente, não publicado)

- **IAM e RBAC dinâmico**: usuários, autenticação por usuário ou e-mail, sessões via cookie, CSRF, perfis de sistema e personalizados, Permission Registry, bootstrap do primeiro administrador e recuperação local de administrador.
- **Persistência e recuperação**: `AtomicJsonStore`, Recovery Bundle v2.0.0 coordenado (PostgreSQL, objetos S3/RustFS e 7 stores JSON), verificação de backup, restore e migração de estado local.
- **Segurança e resiliência**: rate limiting, validação de `TRUST_PROXY`, hardening de containers, migrações Drizzle `0009`–`0012`, campanhas R1–R6.
- **Settings e experiência**: Settings Registry, preferências pessoais, Feature Flags e Module Manager.
- **Documentation Portal**: guias públicos em PT-BR/EN em `docs/published/`.

### Branch `feat/settings-admin-3.0` (implementado no worktree, não publicado)

- **Appearance 3.0 / Theme Studio**: seis famílias de tema (variantes light/dark), 15 cores de destaque estáveis, densidade de interface, precedência pessoal > workspace > sistema, preview e persistência.
- **Admin Center 4.0**: identidade visual institucional, gestão de usuários, perfis/RBAC e matriz de permissões, Module Manager 3.0, infraestrutura, dados/recuperação e auditoria.
- **User Quick Settings** e preferências pessoais no workspace.
- **Documentation Portal 2.1**: catálogo e busca gerados a partir de `docs/published/`, navegação bilíngue e assets de documentação.

Esses itens não fazem parte de uma release publicada até que o candidato seja validado e publicado pelo runbook oficial.

## Em desenvolvimento

- **Promoção do candidato `v0.2.0`**: publicação bloqueada por reservas registradas (risco residual de imagem base opcional `cloudflared`, débito de fixture pré-IAM e CI remoto pendente de autorização).
- **Event CRM Beta**: evolução incremental do módulo existente; continua desativado por padrão.

## Planejado

- **Event Management (Camada 3)**: agenda, palestrantes, credenciamento e inscrições/ticketing.
- **ERP (Camada 4)**: faturamento e operações de eventos.
- **Relatórios pós-evento e exportações adicionais**.
- **Novos catálogos de idioma** além de `pt-BR` e `en`.
- **Validação de capacidade para 500 participantes (500-VU)**: não homologada; o limite validado é de 100 participantes no soak R5.

## Critérios de aceite para novas entregas

- Escopo alinhado a um módulo isolado em `modules/<tool-id>` ou a um pacote compartilhado.
- Contrato Zod e manifesto válidos quando houver novo módulo.
- Documentação canônica atualizada (PT-BR e EN quando aplicável), ADR registrado para decisões arquiteturais e `CHANGELOG.md` atualizado.
- Portões aplicáveis aprovados: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `make orchestration-test`, `pnpm build` e `pnpm test:e2e`; validações documentais quando houver mudança em documentação, i18n ou workflows.
