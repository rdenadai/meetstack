# Handoff da fase 1B.3 para decisão sobre a 1B.4

**Data** 2026-12-12  
**Origem** Claude-1B1-Backend (`a7@wal-desktop`), execução 1B.3-R1, consultada via Facade  
**Destino** Mantenedor do MeetStack  
**Base local** `d5a9c50`, com alterações de várias fases no diretório de trabalho

## Parecer

**Planejamento e revisão de contratos da 1B.4 podem avançar. A autorização de implementação permanece com o mantenedor.** Para encerrar a 1B.3 como base da implementação, reproduza os portões em uma revisão identificável, resolva as falhas da API e confirme a saúde do runtime. A validação para publicação também depende do CI.

## Entrega observada

- O Claude declarou concluída a 1B.3-R1 e reportou sucesso em typecheck, lint, formatação, testes e build. Ao consultar o Facade, o agente ainda preparava o próprio handoff.
- A implementação local inclui catálogo central de papéis e permissões, gestão de papéis customizados, permissões efetivas, proteção do último administrador e autorização de operações privilegiadas nos namespaces `/`, `/quiz`, `/wordcloud` e `/presentations`. As migrações `0009` e `0010` cobrem identidade e RBAC.
- A R1 registra a remoção do token administrativo estático. Na inspeção de `apps/api/src`, sobrou uma menção em comentário. O workflow local já define PostgreSQL 16 como serviço para testes. Essas evidências locais atualizam as reservas históricas de [Final Validation](FINAL_VALIDATION.md).
- O teste de importação de apresentação cobre 401 para leitura do deck protegido sem credenciais e 200 com cookie IAM e Bearer do host. A rota de storage preserva o status de erros de parsing do Fastify. Esses caminhos constam do relato da R1 e foram conferidos no código.
- O [estado de execução](../EXECUTION_STATE.json) ainda registra a 1B.3 como `PENDING_APPROVAL`. A auditoria e a validação de 11/12 antecedem a R1. A reconciliação formal do estado depende da aceitação da revisão pelo mantenedor.

- O cabeçalho `x-workspace-id` ainda seleciona configurações de workspace em rotas de apresentação e de administração de módulos. Falta confirmar que essa seleção está vinculada ao contexto autorizado em cada rota relevante, conforme o critério do [Master Plan](../MASTER_PLAN.md).

## Ponto de partida para a equipe da 1B.4

1. Usar [auth-routes.ts](../../../../apps/api/src/auth-routes.ts), [rbac-routes.ts](../../../../apps/api/src/rbac-routes.ts) e [iam.ts](../../../../packages/contracts/src/iam.ts) como contratos vigentes. Já existem rotas de bootstrap, login, logout, perfil, senha, sessões, usuários, papéis e permissões. Carregar identidade por `/api/auth/me` e permissões por `/api/auth/me/permissions`. Preservar cookies, CSRF e autorização no servidor.
2. Confirmar os contratos de leitura da auditoria administrativa e de upload de avatar antes de estimar a entrega completa. A inspeção encontrou `audit.read` e o campo `avatarKey`. A interface precisa de contratos de transporte confirmados para ambos os fluxos.
3. Seguir o [Master Plan](../MASTER_PLAN.md) para a área de identidade na Sidebar e as telas de conta e administração. Cobrir estados autenticado, anônimo, troca obrigatória de senha e acesso negado. Validar telas e navegação por teclado em PT-BR e EN, nos temas claro e escuro e nos layouts móvel e desktop.
4. Preservar o acesso público por QR às salas, ao palco e aos fluxos de participação. Cobrir a separação entre permissões da conta e autorização do host em E2E, incluindo a privacidade das notas e dos slides futuros.

## Validação nesta revisão

| Verificação               | Resultado                                                                                                                                                                                                                                                                                                                               |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck e build         | Passaram, 20/20 e 11/11 tarefas Turbo, com cache.                                                                                                                                                                                                                                                                                       |
| Orquestração              | 38/38 testes passaram.                                                                                                                                                                                                                                                                                                                  |
| RBAC e PostgreSQL focados | 6 testes RBAC passaram. A suíte PostgreSQL foi pulada sem `MEETSTACK_TEST_DATABASE_URL`. A migração real e a concorrência do último administrador seguem pendentes de confirmação independente na R1.                                                                                                                                   |
| Lint                      | Falhou com 5 erros nos scripts locais `debug_storage.mjs` e `test_roles_verify.ts`, além de 45 avisos.                                                                                                                                                                                                                                  |
| Formatação                | Falhou em 107 arquivos, incluindo código da API, documentação e arquivos do ambiente de benchmark.                                                                                                                                                                                                                                      |
| Testes do monorepo        | Falharam na API, com 28 falhas, 110 sucessos e 6 casos pulados. As falhas incluem respostas 401 em fluxos de apresentação, quiz e sessão e divergências de validação no storage. A origem de cada falha ainda precisa ser isolada.                                                                                                      |
| Playwright                | A suíte completa foi interrompida após 6 falhas observadas. O teste focado de segurança registrou 1 sucesso e 1 falha. A criação de deck retornou 401 antes das verificações de privacidade da plateia.                                                                                                                                 |
| Runtime Docker            | `meetstack-api` em ciclo de reinício com código de saída 1. O log registra `Database unavailable` no startup. A causa da indisponibilidade segue pendente. Web, PostgreSQL, Redis e RustFS estavam saudáveis na consulta. Nenhuma imagem foi reconstruída, nenhum contêiner foi recriado e nenhuma migração foi aplicada nesta revisão. |

**Primeiro passo para o mantenedor** Identificar a revisão que corresponde ao relato da R1 e reproduzir os testes com PostgreSQL descartável. Usar os casos que hoje retornam 401 para distinguir testes com autenticação defasada de regressões de contrato antes de liberar a 1B.4.
