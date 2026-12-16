# 06 — Runbook de Release e Documentação Automatizada

Este runbook cobre a preparação documental, validação, publicação controlada e recuperação de releases do MeetStack. A automação mantém `CHANGELOG.md`, release notes versionadas PT-BR/EN, manifesto (`docs/releases/releases-manifest.json`), índice de releases, referências de versão dos READMEs e catálogo do Documentation Portal a partir da mesma fonte.

## 1. Responsabilidades

| Etapa               | Workflow / comando                                                              | Responsabilidade                                                                                                                                                     |
| :------------------ | :------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preparação          | `.github/workflows/release-prepare.yml` (`workflow_dispatch`)                   | Validar versão, levantar alterações desde a tag anterior aplicável, gerar documentação, validar, criar/atualizar branch `release/vX.Y.Z` e Release PR                |
| Integração contínua | `.github/workflows/ci.yml` + `ci-reusable.yml`                                  | Job `documentation-validation` (índice, docs, manifestos, release notes, README) + quality gates + segurança + Docker + E2E                                          |
| Publicação          | `.github/workflows/release.yml` (tag `vX.Y.Z` ou `workflow_dispatch` na `main`) | Validar tag/versão/manifesto/checksums, reexecutar CI no commit exato, usar as release notes versionadas na GitHub Release e publicar somente o candidato autorizado |

A preparação nunca publica uma release. A tag e a GitHub Release só são criadas na etapa controlada de publicação.

## 2. Comandos locais

```bash
# Pré-visualizar geração sem escrever arquivos
pnpm release:docs:dry-run --version 0.2.1 --release-type stable
pnpm release:docs:dry-run --version 0.2.1 --fixture scripts/release/__fixtures__/release-0.2.1.json

# Gerar/atualizar a documentação de uma versão em preparação
pnpm release:docs:generate --version 0.2.1 --release-type stable --use-github
pnpm release:docs:generate --version 0.3.0-rc.1 --release-type prerelease

# Atualizar o índice/catálogo do portal e validar
pnpm docs:index
pnpm release:docs:validate
node scripts/validate-docs.mjs
node scripts/validate-i18n.mjs
node scripts/validate-readme-parity.mjs
node scripts/build-docs-index.mjs --check
```

O gerador usa apenas Node.js nativo, reutiliza `scripts/release-semver.mjs` e é determinístico: reexecutar com o mesmo intervalo/versão não duplica seções, não altera datas já registradas e não modifica versões publicadas.

## 3. Release Preparation (`workflow_dispatch`)

1. No GitHub, abra **Actions → Release Preparation → Run workflow**.
2. Informe:
   - `version`: SemVer desejado (`X.Y.Z` ou `X.Y.Z-prerelease`).
   - `release_type`: `stable` ou `prerelease` (precisa corresponder ao formato da versão).
   - `base_ref`: referência autorizada de origem (padrão `main`).
   - `dry_run`: `true` apenas gera o resumo/valida sem criar branch, commit, push ou PR.
3. O workflow:
   - valida a versão e identifica a tag SemVer anterior aplicável por ancestralidade (`git tag --merged`, maior versão menor que a alvo; estáveis ignoram prereleases);
   - coleta commits (`git log` sem merges) e, com `--use-github`, PRs mergeadas/labels/descrições estruturadas via `gh`;
   - classifica mudanças (Features, Improvements, UI/Experience, Fixes, Security, Infrastructure, Performance, Documentation, Dependencies, Breaking Changes, Migrations, Deprecations, Known Limitations), preservando mudanças internas fora das notas;
   - gera `docs/releases/vX.Y.Z/release-notes.pt-BR.md` e `release-notes.en.md`, cópias publicáveis em `docs/published/{locale}/release-notes-vX.Y.Z.md`, seção do `CHANGELOG.md`, bloco de versão dos READMEs, índice `docs/releases/README.md`, `docs/releases/releases-manifest.json` e catálogo/busca do portal;
   - atualiza a versão do `package.json` raiz e dos apps cuja versão acompanha a distribuição; pacotes internos com versionamento independente não são alterados;
   - executa `prettier`, `build-docs-index`, validadores de docs/i18n/README e release docs, e `format:check`;
   - cria/atualiza a branch determinística `release/vX.Y.Z`, faz commit `chore(release): prepare vX.Y.Z` e abre/atualiza o PR `chore(release): prepare vX.Y.Z` com resumo e pendências.
4. Se a branch já existir, o workflow atualiza a branch somente com push fast-forward, sem force-push; o PR existente é atualizado em vez de duplicado.
5. `dry_run=true` não altera o repositório remoto e publica o resumo como artifact do workflow.

### Permissões e disparo do CI no Release PR

- O job de preparação usa `contents: write`, `pull-requests: write` e `actions: write` apenas para criar/atualizar branch/PR e disparar o CI.
- PRs criados com o `GITHUB_TOKEN` padrão **não** disparam automaticamente workflows de `pull_request`/`push` criados pelo próprio token. O workflow tenta `gh workflow run ci.yml --ref release/vX.Y.Z` como fallback; para disparo automático completo via evento de PR, configure o secret opcional `RELEASE_AUTOMATION_TOKEN` com permissões mínimas (fine-grained: contents/pull requests/actions) ou execute o CI manualmente na branch.
- Os workflows de validação continuam com permissões de leitura; somente publicação recebe `contents: write`.

## 4. Revisão do Release PR

Antes do merge, revise no PR:

- release notes PT-BR e EN (mesmo conjunto de mudanças, sem traduções fictícias);
- `translationPending`: deve estar vazio para releases estáveis; o validador bloqueia publicação com pendências;
- maturidade/disponibilidade dos módulos (CRM permanece Beta/desativado por padrão; Event Management e ERP são planejados — não alterar maturidade automaticamente);
- breaking changes, migrações, configurações e limitações conhecidas;
- `CHANGELOG.md` preservando seções históricas;
- catálogo do Portal (`docs/published/` e `apps/web/src/docs/generated/`) e índice de releases;
- checks do CI (`documentation-validation` + quality gates + security + Docker/E2E).

### Categorização e labels

Categorias de GitHub Release automática estão em `.github/release.yml`. Labels usadas pelo gerador/PR template: `feature`, `features`, `enhancement`, `improvement`, `refactor`, `ui`, `ux`, `accessibility`, `design`, `bug`, `bugfix`, `fix`, `security`, `infrastructure`, `docker`, `ci`, `deployment`, `performance`, `perf`, `documentation`, `docs`, `dependencies`, `deps`, `breaking-change`, `migration`, `migrations`, `deprecation`, `deprecations`, `skip-changelog` e `internal`.

O PR template fornece `**PT-BR:**`/`**EN:**` para notas, breaking changes, migrações, depreciações e limitações conhecidas, além da opção `Internal-only` (nunca usar para ocultar breaking/security).

## 5. Publicação Controlada

A publicação continua condicionada à aprovação do mantenedor e às reservas históricas registradas nas release notes (ex.: `v0.2.0` GO WITH RESERVATIONS, CI remoto e aceite de imagem base).

1. Faça merge do Release PR na `main` via Squash Merge após checks verdes.
2. Verifique o commit final em `main` (`git rev-parse HEAD`).
3. Publique de forma controlada:
   - **Tag autorizada (recomendado):** `git tag -a vX.Y.Z -m "MeetStack vX.Y.Z" && git push origin vX.Y.Z` (prerelease: `vX.Y.Z-rc.1`).
   - **Manual:** **Actions → Release → Run workflow** na branch `main` com versão explícita (apenas estável).
4. `.github/workflows/release.yml`:
   - valida formato/ancestralidade da tag e correspondência `tag == v<manifest.version> == package.json.version`;
   - valida manifesto, checksums dos documentos, changelog, pendências de tradução, catálogo do portal e SHA exato (`--verify-tag-ref`);
   - executa `ci-reusable.yml` (inclui `documentation-validation`, quality gates, segurança, Docker e E2E);
   - no job de publicação, revalida a documentação no commit exato, extrai o corpo da release note versionada em inglês para `/tmp/release-notes.md` e cria a GitHub Release com `--notes-file` (nunca gera notas divergentes);
   - aplica guarda de idempotência da tag e `--prerelease` quando a tag contém sufixo de pré-release.
5. **Artefatos públicos:** preserve a allowlist da R6 — apenas release notes, artefatos de distribuição autorizados, SBOMs, `SHA256SUMS.txt` e manifesto público. Nunca anexe dumps, backups, logs sensíveis, credenciais, tarballs privados de auditoria, caches ou evidências com dados pessoais. O fluxo atual valida documentação e cria a GitHub Release; o upload de binários/SBOMs permanece no procedimento controlado de publicação do mantenedor.
6. **Sincronização pós-publicação controlada:** para refletir o estado `published` no manifesto, índice e catálogo do portal sem alterar a tag, o commit publicado ou os arquivos de release notes versionadas, execute em um PR documental posterior:

   ```bash
   pnpm release:docs:sync-published --version X.Y.Z --dry-run
   pnpm release:docs:sync-published --version X.Y.Z
   pnpm docs:index
   pnpm release:docs:validate
   ```

   O comando atualiza apenas `docs/releases/releases-manifest.json`, o bloco gerado de `docs/releases/README.md`, o bloco de versão atual dos READMEs (quando a versão é a mais recente) e o catálogo/busca do portal; os checksums das release notes permanecem intactos.

## 6. Idempotência, concorrência e prevenção de loops

- `release-prepare.yml` usa `concurrency: release-prepare-<version>` sem cancelamento e branch determinística; reexecuções atualizam o mesmo PR sem duplicar seções/índices.
- `release.yml` usa `concurrency: release-main` sem cancelamento; tag já existente no mesmo SHA encerra de forma idempotente; tag em SHA diferente falha.
- O gerador recusa regravar versão com status `published`/`candidate` ou tag existente (`RELEASE_DOCS_IMMUTABLE` / `TAG_ALREADY_EXISTS`) e preserva entradas históricas do changelog.
- Workflows de preparação, validação e publicação são separados; commits `chore(release)` disparam CI completo (não fast-path docs-only), evitando ligações circulares de geração.

## 7. Falhas e recuperação

- **Falha no `dry_run`/geração:** corrija o input/fixture/PR metadata e reexecute; nenhuma alteração remota ocorre.
- **Falha na validação do Release PR:** corrija os documentos/fonte indicados no log (`[release-docs:error]`), rode os comandos locais e faça novo commit no PR.
- **Falha no `ci-gate` da publicação:** nenhuma GitHub Release é criada; corrija via novo PR para `main` e crie nova tag apenas para o novo commit (nunca mover tag existente).
- **Tag criada sem GitHub Release:** com o mesmo SHA, reexecute o workflow `Release` ou use `gh release create vX.Y.Z --target <SHA> --notes-file /tmp/release-notes.md` somente após validar `node scripts/release/validate-release-docs.mjs --version X.Y.Z --tag vX.Y.Z --verify-tag-ref --require-zero-pending`.
- **Rollback de release:** nunca apague ou mova tag pública já consumida (`git push --force`). Publique patch `vX.Y.(Z+1)` com `revert:`/`fix:`.

## 8. Documentação Relacionada

- [Arquitetura CI/CD](02-ci-cd-architecture.md)
- [Política de Versionamento](03-release-versioning-policy.md)
- [Segurança e Quality Gates](04-security-quality-gates.md)
- [Governança de Repositório](05-repository-governance.md)
- [Índice de Releases](../../releases/README.md)
- [Manifesto de Releases](../../releases/releases-manifest.json)
