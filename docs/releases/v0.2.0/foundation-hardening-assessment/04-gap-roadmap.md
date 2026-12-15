# Gap analysis e roadmap de reavaliação

Este documento é planejamento de auditoria, não autorização para implementar correções.

## P0 — necessário antes de nova decisão

- Congelar um commit releaseável e alinhar versão/tag com `v0.2.0`.
- Corrigir e reexecutar lint e format check.
- Corrigir ou atualizar contratos E2E e obter suíte verde, registrando o conjunto completo.
- Avaliar e resolver a vulnerabilidade HIGH de `react-router` conforme compatibilidade do projeto.

## P1 — hardening e evidência operacional

- Centralizar a fonte de identidade do frontend e validar isolamento efetivo de workspace.
- Definir, executar e documentar backup/restore/PITR.
- Revalidar persistência, integridade, falhas parciais e readiness com infraestrutura configurada e in-memory.
- Executar benchmark, carga, offline/reconnect, acessibilidade por teclado e viewports móveis.
- Validar proteção e sanitização dos endpoints de System Information.

## P2 — qualidade contínua

- Integrar explicitamente `pnpm test:e2e` ao pipeline de release.
- Adicionar testes de contrato para AuthenticationGate, Workspace, breadcrumbs, trigger da Sidebar, autorização de settings e estados parciais.
- Registrar métricas de bundle e limites de performance.

## Critério de saída

Reabrir a decisão somente quando houver artefato imutável, todos os gates obrigatórios executados, ausência de blocker HIGH não aceito, evidência de recovery e relatório independente atualizado. A ausência de evidência deve continuar sendo classificada como `UNKNOWN`/`NOT TESTED`, nunca como sucesso.
