---
id: crm-guide
title: "CRM de Eventos — Da prospecção à entrega da contrapartida"
description: "Centralize contatos, organizações, patrocínios e contrapartidas por edição (Beta — desativado por padrão na v0.2.0)."
category: event-management
order: 1
locale: pt-BR
slug: crm-guide
keywords: ["crm-guide", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: beta
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/crm-guide.md
visibility: public
---

# CRM de Eventos — Da prospecção à entrega da contrapartida

> [!NOTE]
> Beta — desativado por padrão na v0.2.0; habilite via Module Manager / Feature Flags.

O **CRM de Eventos** do MeetStack centraliza contatos, organizações, relacionamentos por edição, captação de patrocínios e agenda de acompanhamento da equipe.

## Fluxo recomendado por edição

1. **Selecione a edição no topo** (ou mantenha _Todas as edições_ para visão consolidada).
2. **Cadastre ou importe contatos e organizações**:
   - Use **Contatos → Importar CSV** para pré-visualizar novos contatos e evitar duplicidades por nome ou e-mail.
   - Abra a ficha do contato ou da organização para editar dados, consultar o histórico e iniciar novas ações.
3. **Vincule papéis em Relacionamentos**:
   - Um mesmo contato pode atuar simultaneamente como palestrante, patrocinador ou parceiro em uma edição.
4. **Conduza patrocínios até a confirmação**:
   - Registre o valor proposto na moeda da negociação (`BRL`, etc.) e avance as etapas em **Lista** ou **Funil**.
   - Ao confirmar, acompanhe as **Contrapartidas a cumprir** com responsável e prazo.
   - Ao encerrar sem acordo, registre o motivo para manter o histórico limpo sem inflar os totais em negociação ou confirmados.
5. **Acompanhe a agenda em Atividades**:
   - Diferencie **Agendar atividade** (gera tarefa pendente) de **Registrar interação realizada** (salva no histórico).
   - Use os filtros _Minhas atividades_, _Vencidas_, _Hoje_ e _Próximas_ e conclua com o próximo acompanhamento já agendado.

## Relacionamento com outros módulos

Os módulos de domínio permanecem isolados entre si. O CRM registra vínculos explicitamente por edição de evento por meio de relacionamentos (`speaker`, `sponsor`, `partner` e outros papéis), atividades, patrocínios e entregas. Contatos podem ser criados manualmente ou importados via CSV; não há captura automática de dados a partir dos módulos ao vivo.

## Relatórios disponíveis

O endpoint de relatórios do CRM (`GET /api/crm/reports`) resume:

- Pipeline de patrocínios por estágio e moeda (proposto, aberto, confirmado, perdido)
- Oportunidades sem próxima ação
- Entregas pendentes e atividades pendentes por edição

## Habilitando o CRM

O CRM de Eventos é Beta e desativado por padrão. Habilite pela interface de administração:

**Admin Center → Module Manager / Feature Flags → habilitar `crm`**

Após habilitar, o CRM aparece para usuários com a permissão `crm.manage`.
