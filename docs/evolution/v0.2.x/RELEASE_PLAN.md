# Release Plan — Série MeetStack v0.2.x

**Versão Atual no Git:** tag `v0.1.2` / `package.json` raiz `0.1.2` (subpacotes e UI ainda reportando `0.1.0` — divergência `F-019`).  
**Regra de Publicação:** Não publicar releases parciais que exponham fluxos de autenticação incompletos ou introduzam regressões de autorização.

---

## 1. Mapa de Versionamento Proposto

| Release                               | Fases Incluídas                   | Objetivo                                                                                                 | Critério de Publicação                                                                                                                                                     |
| ------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`v0.2.0-rc.1`** (Interno / Staging) | `1B.1` + `1B.2` + `1B.3` + `1B.4` | Pacote completo de Segurança + IAM + RBAC + UI de Conta/Sidebar (nunca publicar IAM sem RBAC/UI prontos) | `QG-01`..`QG-16`, `QG-22`..`QG-27` em `PASS`                                                                                                                               |
| **`v0.2.0-rc.2`** (Interno / Staging) | `1C` + `1D` + `1E`                | Persistência PostgreSQL unificada, correções funcionais, carga real 30→500 (stress 1000), fallback 2D    | `QG-17`..`QG-21`, `QG-28` em `PASS`                                                                                                                                        |
| **`v0.2.0`** (GA — Produção)          | `1F` concluída                    | Release oficial homologada para eventos reais                                                            | **Todos os 30 gates (`QG-01`..`QG-30`) em `PASS`**, auditoria independente via Facade Code aprovada, versões unificadas (`0.2.0`) em todos os pacotes, `/health` e Sidebar |
| **`v0.2.1+`** (Manutenção)            | Patches pós-GA                    | Correções cirúrgicas de estabilidade, segurança ou acessibilidade sem quebrar contratos                  | Regressão + gates aplicáveis em `PASS`                                                                                                                                     |

---

## 2. Compatibilidade e Estratégia de Upgrade (`v0.1.2 → v0.2.0`)

1. **Backup pré-upgrade:** Instruções claras de backup de `postgres_data` e `rustfs_data` antes de atualizar imagens Docker.
2. **Migrations automáticas não-destrutivas:** Novas tabelas IAM/RBAC/persistência criadas aditivamente; colunas de ownership legadas aceitam `NULL`.
3. **Importação de JSONs legados:** Script idempotente preserva quizzes, word clouds, mascot racer e configurações existentes.
4. **Primeiro acesso após upgrade:** Se nenhum `ADMIN` existir no banco, o sistema entra em modo `/setup` protegido por bootstrap token (zero credenciais padrão) e orienta a criação do primeiro administrador.
5. **Participação pública inalterada:** Links e QR Codes de sessões continuam funcionando sem conta para a plateia.
