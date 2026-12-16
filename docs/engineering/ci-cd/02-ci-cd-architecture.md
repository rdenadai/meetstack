# 02 — Arquitetura de CI/CD

## 1. Fluxo End-to-End

```mermaid
flowchart LR
    PREP["release-prepare.yml (workflow_dispatch)"] --> GEN["generate-release-docs.mjs"]
    GEN --> DOCS["CHANGELOG + release notes PT-BR/EN + manifesto + portal"]
    DOCS --> RPR["Release PR (release/vX.Y.Z)"]
    RPR --> CI["ci.yml / ci-reusable.yml (documentation-validation + gates)"]
    CI -->|Aprovado + revisão| M["Squash Merge em main"]
    M --> TAG["Tag autorizada vX.Y.Z / -pre"]
    TAG --> REL["release.yml"]
    REL --> GATE["ci-reusable.yml (mesmo GITHUB_SHA)"]
    GATE -->|Aprovado| VAL["validate-release-docs.mjs (tag/versão/manifesto/notas)"]
    VAL --> GH["GitHub Release com release notes versionadas"]
```

## 2. Separação de Responsabilidades dos Workflows

| Workflow                                | Trigger                                                                    | Responsabilidade                                                                                                                                                                                                                                                                                            |
| --------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/ci-reusable.yml`     | `workflow_call`                                                            | Fonte única da verdade dos quality gates: job dedicado `documentation-validation` (índice/catálogo, docs, release notes, manifestos, README), formatação, lint, i18n, typecheck, testes unitários/integração, orquestração, build, Docker Compose config, build de imagens Docker e smoke test com cleanup. |
| `.github/workflows/ci.yml`              | `pull_request` (`main`), `push` (`main`, `release/*`), `workflow_dispatch` | Valida título SemVer do PR (`semantic-pr`) e invoca `ci-reusable.yml`.                                                                                                                                                                                                                                      |
| `.github/workflows/release-prepare.yml` | `workflow_dispatch` (version, release_type, base_ref, dry_run)             | Gera documentação versionada e PR de release (`release/vX.Y.Z`) sem publicar; valida documentos, manifesto, índice e formatação antes do commit.                                                                                                                                                            |
| `.github/workflows/release.yml`         | `push` (`tags v*.*.*`), `workflow_dispatch` (restrito a `refs/heads/main`) | Valida tag/versão/manifesto/release notes, invoca `ci-reusable.yml` no mesmo `GITHUB_SHA` e publica a GitHub Release usando as release notes versionadas como conteúdo.                                                                                                                                     |
| `.github/workflows/security.yml`        | `push` (`main`), `pull_request` (`main`), `schedule` semanal               | Executa Secret Scanning (`gitleaks`), SAST (`CodeQL`), auditoria de dependências (`pnpm audit`) e scanning de imagens Docker (`Trivy`).                                                                                                                                                                     |

## 3. Garantias Estruturais

- **Impossibilidade de release não homologada ou divergente:** `release.yml` chama `ci-reusable.yml` no mesmo commit `GITHUB_SHA`, valida `tag == v<versão do manifesto> == package.json.version`, checksums documentais, changelog e ausência de traduções pendentes; qualquer falha impede a publicação. O conteúdo da GitHub Release é extraído da mesma release note versionada do commit.
- **Restrição estrita à `main`:** o job `verify-branch` e a condição `if: github.ref == 'refs/heads/main'` impedem publicação manual a partir de qualquer outra branch.
- **Proteção contra concorrência:** `concurrency: { group: release-main, cancel-in-progress: false }` serializa execuções na `main` para evitar corrida na criação de tags.
- **Imutabilidade de Actions:** 100% das Actions são fixadas por commit SHA de 40 caracteres verificado via `git ls-remote`.
- **Menor privilégio e timeouts:** `permissions` mínimas por workflow/job e `timeout-minutes` explícito em todos os jobs.
