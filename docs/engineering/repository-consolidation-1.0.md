# Repository & Documentation Consolidation 1.0

**Data:** 2026-12-16  
**Branch:** `feat/settings-admin-3.0`  
**HEAD:** `641965a2694c124c8a9d593ca4483a92d531fcb3`  
**Escopo:** consolidação documental, higiene do repositório, referências, scripts, Makefile, ignores e validação. Nenhuma funcionalidade de produto foi adicionada ou redesenhada.

## 1. Baseline preservada

- O worktree já continha alterações do mantenedor em código, testes, i18n, `apps/web`, `packages/*`, `scripts/validate-docs.mjs` e remoções não commitadas de `docs/evolution/v0.2.x/` e `docs/releases/v0.2.0/` (105 arquivos). Essas alterações foram preservadas e não receberam reset, stash, checkout ou limpeza.
- O último candidato homologado permanece identificado pelo commit `641965a` (`v0.2.0`, GO WITH RESERVATIONS, não publicado, sem tag `v0.2.0`).
- Nenhuma tag, commit histórico, checksum, volume Docker, banco de dados, backup, `.env` ou instalação principal foi alterado. Não houve commit, push, merge, tag, deploy ou publicação.

## 2. Inventário classificado

| Caminho anterior                                                                           | Classificação   | Destino / ação                                                                                                               | Justificativa                                                                                       |
| :----------------------------------------------------------------------------------------- | :-------------- | :--------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| `audit-results.md`, `audit-results-pt.md`, `audit-summary-1b3r2.txt`                       | ARCHIVE         | `docs/archive/v0.2.0/audit-1b3r2/`                                                                                           | Evidência histórica de auditoria; removida da raiz e fora do portal público                         |
| `RBAC_AUDIT_REPORT.md`, `iam_architecture_review.md`                                       | ARCHIVE         | `docs/archive/v0.2.0/iam-rbac-audit/`                                                                                        | Evidência histórica de revisão IAM/RBAC                                                             |
| `R4_RECOVERY_ACCEPTANCE_REVIEW.md`                                                         | ARCHIVE         | `docs/archive/v0.2.0/r4-recovery/`                                                                                           | Evidência de aceite R4                                                                              |
| `baseline-analysis.md`                                                                     | ARCHIVE         | `docs/archive/v0.2.0/settings-admin-3.0-baseline.md`                                                                         | Planejamento concluído; preservado como registro histórico                                          |
| `RELATORIO_FINAL.md`                                                                       | ARCHIVE         | `docs/archive/v0.2.0/quiz-word-cloud-iam-closure.pt-BR.md`                                                                   | Relatório intermediário concluído                                                                   |
| `debug_storage.mjs`                                                                        | DELETE          | Removido                                                                                                                     | Script de depuração que editava código-fonte em disco; sem referências                              |
| `test_roles_verify.ts`                                                                     | DELETE          | Removido (e entrada removida de `.prettierignore`)                                                                           | Script ad hoc sem referências                                                                       |
| `scripts/extract_wrestler_details.py`, `extract_wwe_wrestlers.py`, `pintoleiro_scraper.py` | DELETE          | Removidos                                                                                                                    | Scripts externos ao domínio do MeetStack, sem referências                                           |
| `scripts/benchmark/venv/`, `__pycache__/`, `benchmark.db*`                                 | GENERATED       | Removidos; padrões adicionados ao `.gitignore`                                                                               | Ambiente Python e artefatos regeneráveis de benchmark                                               |
| `scripts/benchmark/benchmark_runner.py`, `test_benchmark_runner.py`                        | REVIEW_REQUIRED | Mantidos no lugar; não referenciados pelo Makefile/projeto                                                                   | Runner experimental apoiado em framework externo; requer decisão do mantenedor                      |
| `docs/engineering/dependency-management/`                                                  | ARCHIVE         | `docs/archive/v0.1.0/dependency-management/`                                                                                 | Ciclo v0.1.0 concluído com baseline desatualizada; preservado integralmente                         |
| `docs/archive/README.md`                                                                   | KEEP            | Criado                                                                                                                       | Índice e regras do arquivo durável                                                                  |
| `docs/releases/README.md`                                                                  | KEEP            | Criado                                                                                                                       | Índice de releases, identidade do candidato e histórico R1–R6                                       |
| `docs/README.md`                                                                           | UPDATE          | Reescrito                                                                                                                    | Índice canônico por público; links quebrados corrigidos                                             |
| `README.md`, `README.pt-BR.md`                                                             | UPDATE          | Atualizados                                                                                                                  | Stack real (Node 24+/26, TS 6, pnpm 10.34.9+), env de infra, setup wizard, links                    |
| `ROADMAP.md`                                                                               | MOVE            | `docs/roadmap/README.md` (links atualizados)                                                                                 | Roadmap único; raiz mantida apenas com documentos normativos/standard do repositório                |
| `CHANGELOG.md`                                                                             | UPDATE          | Seção `[Unreleased]` adicionada                                                                                              | Registra Settings/Admin/Appearance/Docs Portal implementados no branch                              |
| `SECURITY.md`                                                                              | UPDATE          | Atualizado                                                                                                                   | Versões suportadas e controles reais de IAM/RBAC/backup                                             |
| `AGENTS.md`, `AI_GUIDE.md`                                                                 | MERGE / DELETE  | Princípios de contribuição com IA incorporados ao `AGENTS.md`; `AI_GUIDE.md` removido                                        | Elimina duplicação de instruções para agentes                                                       |
| `GOVERNANCE.md`                                                                            | MERGE / DELETE  | Conteúdo incorporado ao `CONTRIBUTING.md`; arquivo removido                                                                  | Governança fica junto ao fluxo de contribuição; reduz arquivos na raiz                              |
| `docs/published/en/*.md`, `docs/published/pt-BR/*.md`                                      | UPDATE          | Guias publicados revisados em ambos os idiomas                                                                               | Correção de comandos inexistentes, papéis, migrações, backup, portas e 6 modos do Word Cloud        |
| `docs/architecture/overview.md`                                                            | UPDATE          | Estado v0.2.0 atualizado                                                                                                     | Removida descrição desatualizada de v0.1.0                                                          |
| `docs/decisions/014-object-storage-integration-and-backup-strategy.md`                     | UPDATE          | Comando `make restore-test` → `make restore-verify`                                                                          | Referência a alvo inexistente                                                                       |
| `Makefile`                                                                                 | UPDATE          | Adicionados `infra-status`, `infra-check`, `storage-smoke`; removidos alvos órfãos `phase1b1`–`phase1b3` e `security-review` | Alvos documentados com scripts existentes; comandos sem script deixaram o help                      |
| `.gitignore`, `.dockerignore`, `.prettierignore`                                           | UPDATE          | Endurecidos                                                                                                                  | Ignora estado local de IA, caches Python, benchmark gerado; build Docker sem env/backups/evidências |

## 3. Documentação consolidada

- **Fontes canônicas:** `docs/README.md` (índice por público), `docs/published/` (guias públicos bilíngues e único catálogo do portal), `docs/architecture/` (arquitetura), `docs/decisions/` (ADRs), `docs/engineering/` (referência interna e CI/CD), `docs/releases/` (histórico de releases), `docs/archive/` (evidências históricas).
- **Status do portal:** catálogo e busca regenerados (`38` registros) a partir de `docs/published/` em PT-BR e EN (`19` documentos por idioma). Relatórios internos e auditorias não entram no catálogo público.
- **Correções técnicas relevantes:** remoção de comandos inexistentes (`make admin-bootstrap`, `make backup-full`, `make test-smoke`, `pnpm dev:api`, `pnpm dev:web`, `make feature-flag`), correção de migrações (`0009_iam_identity`, `0010_rbac_permissions`, `0011_rbac_role_status_version`, `0012_iam_username_and_password_changed`), portas e profiles reais do Compose, fluxo de bootstrap e recuperação de administrador, papéis de sistema, 6 modos do Word Cloud, e Limites de capacidade alinhados às release notes R5.
- **Idioma:** todos os guias publicados foram atualizados com paridade estrutural PT-BR/EN (headings e blocos de código); `validate-i18n` confirmou 10 namespaces e 1.350 chaves.

## 4. Evidências e segurança

- Evidências históricas R1–R6 permanecem no histórico Git do commit `641965a`; as remoções preexistentes no worktree foram preservadas. Documentos de auditoria/planejamento da raiz foram movidos para `docs/archive/` e não são referenciados pelo portal.
- `backups/`, `artifacts/`, `memory/`, `.agents/` e `.env` permaneceram locais e ignorados; nenhum segredo, dump ou backup foi adicionado ao repositório. Não há `.env`, backup ou chave rastreados pelo Git.
- A instalação principal, containers, volumes, bancos e backups locais não foram modificados; apenas `docker compose config -q` foi executado para validação de configuração.

## 5. Validação executada

| Gate                                                                         | Resultado                                                                                                 |
| :--------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`                                                          | PASS                                                                                                      |
| `pnpm lint`                                                                  | PASS (0 erros; 51 warnings preexistentes)                                                                 |
| `pnpm typecheck`                                                             | PASS (20/20 tarefas)                                                                                      |
| `pnpm test`                                                                  | PASS (20/20 tarefas)                                                                                      |
| `pnpm build`                                                                 | PASS (11/11 tarefas)                                                                                      |
| `pnpm audit --prod --audit-level=high`                                       | PASS (sem vulnerabilidades conhecidas)                                                                    |
| `pnpm audit --prod --audit-level=moderate`                                   | PASS (sem vulnerabilidades conhecidas)                                                                    |
| `make orchestration-test`                                                    | PASS (40/40 testes)                                                                                       |
| `pnpm docs:index`                                                            | PASS (38 registros)                                                                                       |
| `node scripts/validate-docs.mjs`                                             | PASS (19 docs × 2 idiomas + índice + paridade README)                                                     |
| `node scripts/validate-i18n.mjs`                                             | PASS (10 namespaces, 1.350 chaves)                                                                        |
| `node scripts/validate-readme-parity.mjs`                                    | PASS (17 H2, 67 links locais, 16 imagens, 1 Mermaid em cada README)                                       |
| `node scripts/agents/validate-workflow.mjs`                                  | PASS (warning preexistente sobre adapter físico `.github/skills/impeccable`)                              |
| `docker compose --env-file infra/.env -f infra/docker-compose.yml config -q` | PASS                                                                                                      |
| Varredura de links locais em `docs/` e READMEs                               | PASS (0 links quebrados)                                                                                  |
| `pnpm test:e2e`                                                              | NOT_RUN — alteração exclusivamente documental/metadata; campanha E2E extensa não aplicável a esta limpeza |

**Participação de agentes:** execução e revisão realizadas pelo OpenCode (política FREE_ONLY). A Facade listou apenas OpenCode em execução e Helix (`agy`) idle; não houve delegação multiagente nem edição concorrente. A validação independente limitou-se aos validadores determinísticos e revisão de links/diff acima.

## 6. Organização de commits proposta (não executada)

1. `docs: consolidate canonical documentation and bilingual guides`
2. `chore(repo): archive historical audits, remove scratch files, harden ignores`
3. `build(make): restore documented infra/storage targets and remove orphan targets`
4. `docs(repo): add consolidation report and release index`

## 7. Revisão adicional dos arquivos da raiz

Após revisão visual da raiz, os documentos normativos restantes foram mantidos e os arquivos redundantes/obsoletos removidos:

| Arquivo da raiz                                      | Decisão                | Justificativa                                                                                                    |
| :--------------------------------------------------- | :--------------------- | :--------------------------------------------------------------------------------------------------------------- |
| `README.md`, `README.pt-BR.md`                       | KEEP                   | Portas de entrada bilíngues do projeto                                                                           |
| `AGENTS.md`                                          | KEEP / UPDATE          | Ponto de entrada dos agentes; recebeu os princípios de contribuição com IA                                       |
| `CHANGELOG.md`                                       | KEEP                   | Histórico oficial de mudanças                                                                                    |
| `CONTRIBUTING.md`                                    | KEEP / UPDATE          | Fluxo de contribuição; absorveu o conteúdo de `GOVERNANCE.md`                                                    |
| `CODE_OF_CONDUCT.md`                                 | KEEP                   | Documento normativo padrão de comunidade                                                                         |
| `SECURITY.md`                                        | KEEP                   | Política de segurança e versões suportadas                                                                       |
| `AI_GUIDE.md`                                        | MERGE / DELETE         | Conteúdo duplicado incorporado ao `AGENTS.md`                                                                    |
| `GOVERNANCE.md`                                      | MERGE / DELETE         | Conteúdo incorporado ao `CONTRIBUTING.md`                                                                        |
| `ROADMAP.md`                                         | MOVE                   | Movido para `docs/roadmap/README.md`, com links internos e externos atualizados                                  |
| `manifest.json`, `logo.png`, `generate-meetstack.sh` | DELETE                 | Artefatos locais obsoletos de empacotamento Slidev/brand; sem referências no projeto                             |
| `.env`, `.env.test`                                  | KEEP / PRIVATE         | Configuração local preservada; ignorada pelo Git                                                                 |
| `.env.example`                                       | KEEP                   | Template seguro de ambiente                                                                                      |
| `skills-lock.json`                                   | KEEP / REVIEW_REQUIRED | Lockfile de skills externas referenciado em `docs/agents/UI-UX-SKILLS.md`; mantido para decisão de versionamento |

Resultado: a raiz mantém apenas sete arquivos Markdown normativos/padrão (`README.md`, `README.pt-BR.md`, `AGENTS.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`) e arquivos de configuração necessários.

## 8. Portabilidade e remoção de referências pessoais/locais

- Caminhos absolutos do workspace pessoal em scripts de skills, runners R5, validador de workflow e documentação de agentes foram substituídos por resolução dinâmica: raiz do repositório derivada do próprio script (`${'${BASH_SOURCE[0]}'}` / `import.meta.url`) ou variável configurável.
- O workflow global passou a usar `$AGENT_WORKFLOW_ROOT` (padrão `~/workflow`), sem caminho absoluto de usuário; o validador torna a verificação externa opcional com aviso quando o workflow global não estiver presente em outro equipamento.
- A fixture de IAM (`apps/api/test/iam-identity-2.0.test.ts`) usa identidade genérica (`Admin User` / `admin.user`) e preserva os mesmos cenários de login por usuário/e-mail e unicidade case-insensitive.
- Identificadores de host local em evidências e relatórios ativos foram reduzidos ao nome do agente/sessão.
- URLs públicas oficiais `github.com/waltenne/meetstack` foram mantidas em README, guias, portal, demo-pipeline e template de segurança, conforme decisão do mantenedor.

Validação adicional: `node scripts/agents/validate-workflow.mjs` PASS, `pnpm format:check` PASS, `bash -n` nos scripts de skills PASS, resolução dinâmica de `socket.io-client` e `playwright` validada, teste `apps/api/test/iam-identity-2.0.test.ts` PASS (2/2).
