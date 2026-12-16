# MeetStack Releases

Registro histórico de releases e homologações do MeetStack.

## Estado atual

<!-- release-index:start -->

| Versão   | Estado                               | Data       | Documentação                                                                                                                                                                                                        |
| :------- | :----------------------------------- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `v0.2.0` | Candidato homologado — não publicado | 2026-12-15 | [PT-BR](v0.2.0/RELEASE_NOTES.pt-BR.md) · [EN](v0.2.0/RELEASE_NOTES.md) · [Changelog](../../CHANGELOG.md)                                                                                                            |
| `v0.1.2` | Publicado                            | 2026-12-09 | [Changelog](../../CHANGELOG.md) · [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.1.2)                                                                                                       |
| `v0.1.1` | Publicado                            | 2026-12-09 | [Changelog](../../CHANGELOG.md) · [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.1.1)                                                                                                       |
| `v0.1.0` | Publicado                            | 2026-12-08 | [PT-BR](../published/pt-BR/release-notes-v0.1.0.md) · [EN](../published/en/release-notes-v0.1.0.md) · [Changelog](../../CHANGELOG.md) · [GitHub Release](https://github.com/waltenne/meetstack/releases/tag/v0.1.0) |

<!-- release-index:end -->

- **Último candidato homologado:** commit `641965a2694c124c8a9d593ca4483a92d531fcb3` (`docs(release): record Bit-R6-Audit verdict and final R6 decision`). Alterações de trabalho não commitadas acima desse commit não fazem parte do candidato homologado `v0.2.0`.
- **Publicação:** o candidato `v0.2.0` não foi publicado. Não há tag `v0.2.0`. Consulte [Runbook de Release](../engineering/ci-cd/06-release-runbook.md).
- **Portal:** as notas públicas ficam em [docs/published/en/release-notes-v0.2.0.md](../published/en/release-notes-v0.2.0.md) e [docs/published/pt-BR/release-notes-v0.2.0.md](../published/pt-BR/release-notes-v0.2.0.md).

## Automação de release

A documentação de cada versão é gerada por `scripts/release/generate-release-docs.mjs` a partir de commits, PRs/labels e metadados verificáveis, com registro em `releases-manifest.json` e publicação automática no portal (`docs/published/`). Comandos locais e fluxo de Release PR/publicação: [Runbook de Release](../engineering/ci-cd/06-release-runbook.md).

## Histórico de homologação R1–R6

O ciclo de Foundation & Hardening foi dividido nas fases R1–R6:

| Fase | Tema                                   | Resultado resumido em                                                                                                   |
| :--- | :------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| R1   | Infraestrutura de testes isolada       | [Release notes](v0.2.0/RELEASE_NOTES.md)                                                                                |
| R2   | Recuperação da infraestrutura E2E      | [Release notes](v0.2.0/RELEASE_NOTES.md)                                                                                |
| R3   | Validação e endurecimento de segurança | [Release notes](v0.2.0/RELEASE_NOTES.md)                                                                                |
| R4   | Persistência e recuperação             | [Release notes](v0.2.0/RELEASE_NOTES.md) · [Revisão R4](../archive/v0.2.0/r4-recovery/R4_RECOVERY_ACCEPTANCE_REVIEW.md) |
| R5   | Resiliência operacional e desempenho   | [Release notes](v0.2.0/RELEASE_NOTES.md)                                                                                |
| R6   | Homologação final de release           | [Release notes](v0.2.0/RELEASE_NOTES.md)                                                                                |

Os relatórios intermediários e decisões finais de R1–R6 foram preservados no histórico Git do commit `641965a` (caminhos `docs/releases/v0.2.0/remediation/` e `docs/evolution/v0.2.x/`). Eles não foram reintroduzidos na árvore ativa durante a consolidação documental porque as remoções já estavam presentes no worktree do mantenedor; não foram alterados, apagados do histórico nem convertidos em release publicada.

## Validade das evidências

Resultados de homologação registrados em `docs/releases/` referem-se ao candidato identificado acima. Uma alteração posterior de código, dependência, configuração ou script invalida a reutilização automática desses resultados como comprovação do novo estado; execute os portões aplicáveis novamente.
