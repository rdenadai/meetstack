---
id: settings-modules-themes
title: "Configurações, Módulos e Temas"
description: "Guia de configurações gerenciais, módulos ativos, Theme Studio e arquitetura de tokens do MeetStack."
category: administration
order: 2
locale: pt-BR
slug: settings-modules-themes
keywords:
  [
    "settings-modules-themes",
    "meetstack",
    "v0.2.0",
    "appearance 3.0",
    "theme studio",
  ]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/settings-modules-themes.md
visibility: public
---

# Configurações, Módulos e Temas

Guia de configurações gerenciais, módulos ativos, Theme Studio e arquitetura de tokens do MeetStack.

## Configurações gerais

As configurações do MeetStack são organizadas em grupos acessíveis pelo painel do organizador. As principais categorias incluem:

### Sistema

- **Idioma**: seleção entre `pt-BR` e `en`
- **Fuso horário**: configuração do fuso para o evento
- **Data e hora**: formato de exibição em telões e relatórios
- **Modo de manutenção**: ativa ou desativa o modo de manutenção

### Recursos

- **Live Presentations**: habilita ou desabilita o motor de apresentações ao vivo
- **Live Raffle**: habilita ou desabilita sorteios CSPRNG
- **Live Interactions**: habilita ou desabilita Quiz e Word Cloud
- **Mascot Racer**: habilita ou desabilita corridas de mascotes

### Segurança

- **Feature Flags**: flags experimentais e de transição
- **Rate Limiting**: limites de requisição por IP/usuário
- **Session Timeout**: tempo até a expiração de sessão inativa
- **IP Allowlist**: endereços permitidos para acesso administrativo

## Módulos disponíveis

O MeetStack é um monorepo modular. Cada módulo pode ser ativado ou desativado independentemente pelo Module Manager.

### Recursos e módulos (v0.2.0)

| Módulo                 | Descrição                                                                            | Status                          |
| :--------------------- | :----------------------------------------------------------------------------------- | :------------------------------ |
| **core**               | Registro de módulos, sessões, Drizzle/Postgres, Redis, storage S3 e Feature Flags    | ✅ Ativo                        |
| **contracts**          | Schemas Zod compartilhados entre frontend e backend                                  | ✅ Ativo                        |
| **ui**                 | Componentes base, QR Code, cascas de engajamento e renderizador Markdown             | ✅ Ativo                        |
| **realtime**           | Abstração de conexão e eventos Socket.IO                                             | ✅ Ativo                        |
| **live-presentations** | Motor de slides (Nativo/Slidev/PDF/PPTX), Q&A, enquetes, reações e links             | ✅ Ativo                        |
| **live-raffle**        | Motor de sorteio CSPRNG com embaralhamento Fisher-Yates e revelação diferida         | ✅ Ativo                        |
| **live-interactions**  | Live Quiz (cronômetro autoritativo, pódio 3D) e Word Cloud (6 modos de visualização) | ✅ Ativo                        |
| **mascot-racer**       | Corridas gamificadas em Three.js com definição autoritativa de ganhadores            | ✅ Ativo                        |
| **crm**                | CRM de Eventos (Beta) — Contatos, organizações, patrocínios e atividades             | ⚠️ Beta (desativado por padrão) |

### Módulos desativados

- **crm**: desativado por padrão. Pode ser habilitado via Feature Flags no painel de configurações.

## Appearance 3.0 e Theme Studio

O Appearance 3.0 separa a personalização visual em quatro dimensões independentes:

- **Família de tema**: define superfícies, sidebar, header, cards, popovers, inputs, bordas, tipografia base e contraste.
- **Modo de aparência**: `light`, `dark` ou `system`.
- **Cor de destaque**: usada em ações primárias, links, seleção, foco, switches, checkboxes, sliders e barras de progresso.
- **Densidade da interface**: `compact`, `comfortable` ou `spacious`.

O Theme Studio unifica os antigos modais **Aparência** e **Cor de destaque** em um único dialog acessível com três abas: **Temas**, **Cores** e **Interface**. O menu pessoal abre a aba correspondente sem perder a rota ou o estado das ferramentas em uso.

### Famílias de tema

Todas as famílias possuem variantes Light e Dark, totalizando doze variantes.

| Família                | Personalidade | Características                                                                |
| :--------------------- | :------------ | :----------------------------------------------------------------------------- |
| **MeetStack Original** | Acolhedora    | Tons naturais e sálvia com superfícies levemente esverdeadas; padrão existente |
| **Graphite**           | Empresarial   | Monocromático em cinza carvão, baixa saturação e bordas discretas              |
| **Slate**              | Corporativa   | Cinza-azulado frio, contraste equilibrado e leitura técnica de tabelas         |
| **Midnight**           | Técnica       | Azul noturno profundo, superfícies técnicas e aparência discreta               |
| **Stone**              | Editorial     | Cinza quente de tons de pedra e leitura confortável                            |
| **Studio**             | Minimalista   | Preto e branco com contraste pronunciado e foco nas ações                      |

O modo **Sistema** acompanha `prefers-color-scheme` e atualiza a variante clara ou escura da família escolhida automaticamente sem alterar a família nem a cor de destaque. O listener é removido no cleanup do provider.

### Cor de destaque independente

A paleta preserva os 15 IDs estáveis de cor existentes. As cores sugeridas de uso principal incluem Sálvia, Esmeralda, Ciano, Azul, Índigo, Violeta, Rosa, Vermelho, Âmbar e Neutro; Turquesa, Fúcsia, Carmim, Laranja e Lima continuam disponíveis para compatibilidade.

Cada cor gera tokens distintos para `primary`, `primary-foreground`, `accent`, `accent-foreground`, `selected`, `selected-foreground`, `ring`, `link`, `interactive-hover` e `interactive-active`. As cores semânticas (`destructive`, `success`, `warning`, `info`) permanecem independentes da cor de destaque: selecionar Vermelho não transforma ações comuns em ações destrutivas.

### Densidade da interface

A aba **Interface** controla:

- **Compacta**: tabelas mais densas, menor espaçamento e foco em produtividade.
- **Confortável**: equilíbrio padrão entre espaço e legibilidade.
- **Espaçosa**: maior espaçamento para formulários e navegação.

A densidade preserva mínimos acessíveis para controles interativos e integra movimento e contraste elevado existentes. Alterações não gravam no backend a cada clique: a pré-visualização é temporária e a persistência ocorre somente em **Aplicar alterações**.

### Pré-visualização e comportamento do modal

O modal de aproximadamente 720 a 860 px no desktop mantém header e footer acessíveis durante a rolagem. Em telas menores o conteúdo empilha ou ocupa a viewport, sem overflow horizontal. A pré-visualização usa os mesmos tokens da interface efetiva e permite alternar entre **Workspace**, **Admin Center** e **Documentação**, com dados ilustrativos e sem disparar operações reais.

- **Aplicar alterações**: valida o rascunho com Zod, persiste via Settings Service, atualiza o provider, exibe feedback e fecha o dialog.
- **Cancelar**, **Escape** ou fechar: descarta o rascunho e restaura o estado confirmado, devolvendo o foco ao gatilho.
- **Restaurar padrão**: remove os overrides pessoais correspondentes para voltar à herança do workspace e aos padrões do sistema.
- **Falha de persistência**: mantém o rascunho, informa o erro e permite nova tentativa sem exibir sucesso falso.

### Precedência das preferências

A resolução visual segue a ordem:

1. Preferência pessoal explícita.
2. Configuração padrão do workspace.
3. Padrão do sistema.

Os campos pessoais `themeFamily`, `theme` e `accentColor` aceitam `null` para representar herança. A identidade institucional do workspace define `defaultThemeFamily`, `defaultAppearanceMode` e `accentColor`, com autorização administrativa server-side e auditoria. Alterações administrativas não sobrescrevem preferências pessoais explícitas; somente usuários sem override herdam o novo padrão.

### Arquitetura de tokens

As definições centrais ficam em:

- `packages/contracts/src/settings.ts`: contratos Zod, IDs estáveis e valores permitidos.
- `apps/web/src/lib/theme-registry.ts`: registro central das seis famílias, variantes, metadados localizados, resolução de preferências e validação de contraste.
- `apps/web/src/lib/accent-tokens.ts`: paleta independente, derivação de tokens interativos e garantia de contraste.
- `apps/web/src/index.css`: tokens semânticos em CSS custom properties e fallback pré-hidratação alinhado ao registro.
- `apps/web/tailwind.config.js`: mapeamento dos tokens para utilitários semânticos.
- `apps/web/src/context/ThemeContext.tsx`: modo, família e listener de `prefers-color-scheme`.
- `apps/web/src/context/UserPreferencesContext.tsx`: resolução de precedência, preview temporário, persistência e isolamento.

Tokens semânticos incluem `background`, `foreground`, `card`, `card-foreground`, `popover`, `popover-foreground`, `secondary`, `secondary-foreground`, `muted`, `muted-foreground`, `border`, `input`, `ring`, `primary`, `primary-foreground`, `accent`, `accent-foreground`, `selected`, `selected-foreground`, `link`, `interactive-hover`, `interactive-active`, `destructive`, `destructive-foreground`, `success`, `warning`, `info`, `sidebar`, `sidebar-foreground`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border` e `sidebar-ring`.

Os tokens são mantidos em HSL para compatibilidade com a arquitetura Tailwind existente. A matriz automatizada valida contraste WCAG 2.2 AA em 6 famílias × 2 variantes × 15 cores de destaque (180 combinações), incluindo texto normal (4,5:1), componentes e foco (3:1), links, seleção, sidebar e destrutivo.

### Criar uma nova família de tema

Para desenvolvedores, adicionar uma família não exige duplicar componentes nem regras específicas por tela:

1. Adicione o novo ID em `THEME_FAMILY_VALUES` em `packages/contracts/src/settings.ts`.
2. Registre a família em `apps/web/src/lib/theme-registry.ts` com nome e descrição localizados PT-BR/EN e tokens Light/Dark.
3. Replique o bloco de fallback pré-hidratação em `apps/web/src/index.css` para a nova família; o teste de sincronização e a matriz de contraste validam os valores.
4. Execute `pnpm typecheck`, `pnpm test` e `pnpm build`. Componentes, Modais, Admin Center e Documentation Portal passam a usar os novos tokens automaticamente.

### Isolamento das interfaces públicas

Preferências pessoais de aparência não alteram automaticamente telões, apresentações públicas, sessões de quiz, sorteios públicos, Word Cloud, Mascot Racer ou interfaces de participantes. Essas rotas usam tokens e regras próprias de identidade visual e o provider força o escopo público para a variante segura original escura, preservando legibilidade à distância. A cor institucional do workspace continua sendo a referência compartilhada aplicável.

### Migração e compatibilidade

- Família ausente em preferências legadas é migrada para **MeetStack Original**.
- Tema escuro, claro ou sistema existente é preservado como override explícito.
- Cor existente é preservada pelo ID ou mapeada para o equivalente mais próximo da paleta.
- Densidade existente é preservada.
- Stores duráveis e o mecanismo de escrita atômica/fsync não foram alterados; nenhum store é recriado ou apagado.

### Evidências visuais

As capturas reais abaixo foram geradas pelo Playwright em 1440 × 900. Os arquivos também estão em `docs/assets/appearance-3.0/` e são servidos em `/docs/assets/appearance-3.0/`.

| MeetStack Original Light                                                             | MeetStack Original Dark                                                            |
| :----------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| ![MeetStack Original Light](/docs/assets/appearance-3.0/variants/original-light.png) | ![MeetStack Original Dark](/docs/assets/appearance-3.0/variants/original-dark.png) |
| **Graphite Light**                                                                   | **Graphite Dark**                                                                  |
| ![Graphite Light](/docs/assets/appearance-3.0/variants/graphite-light.png)           | ![Graphite Dark](/docs/assets/appearance-3.0/variants/graphite-dark.png)           |
| **Slate Light**                                                                      | **Slate Dark**                                                                     |
| ![Slate Light](/docs/assets/appearance-3.0/variants/slate-light.png)                 | ![Slate Dark](/docs/assets/appearance-3.0/variants/slate-dark.png)                 |
| **Midnight Light**                                                                   | **Midnight Dark**                                                                  |
| ![Midnight Light](/docs/assets/appearance-3.0/variants/midnight-light.png)           | ![Midnight Dark](/docs/assets/appearance-3.0/variants/midnight-dark.png)           |
| **Stone Light**                                                                      | **Stone Dark**                                                                     |
| ![Stone Light](/docs/assets/appearance-3.0/variants/stone-light.png)                 | ![Stone Dark](/docs/assets/appearance-3.0/variants/stone-dark.png)                 |
| **Studio Light**                                                                     | **Studio Dark**                                                                    |
| ![Studio Light](/docs/assets/appearance-3.0/variants/studio-light.png)               | ![Studio Dark](/docs/assets/appearance-3.0/variants/studio-dark.png)               |

Theme Studio em desktop e mobile:

![Theme Studio desktop](/docs/assets/appearance-3.0/theme-studio-desktop.png)

![Theme Studio mobile](/docs/assets/appearance-3.0/theme-studio-mobile.png)

Combinações independentes de família e cor de destaque em Workspace, Admin Center e Documentation Portal:

| Combinação                      | Workspace                                                                                    | Admin Center                                                                         | Documentation Portal                                                               |
| :------------------------------ | :------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| **MeetStack Original + Sálvia** | ![Original Sálvia Workspace](/docs/assets/appearance-3.0/combos/original-sage-workspace.png) | ![Original Sálvia Admin](/docs/assets/appearance-3.0/combos/original-sage-admin.png) | ![Original Sálvia Docs](/docs/assets/appearance-3.0/combos/original-sage-docs.png) |
| **Graphite + Azul**             | ![Graphite Azul Workspace](/docs/assets/appearance-3.0/combos/graphite-blue-workspace.png)   | ![Graphite Azul Admin](/docs/assets/appearance-3.0/combos/graphite-blue-admin.png)   | ![Graphite Azul Docs](/docs/assets/appearance-3.0/combos/graphite-blue-docs.png)   |
| **Slate + Esmeralda**           | ![Slate Esmeralda Workspace](/docs/assets/appearance-3.0/combos/slate-emerald-workspace.png) | ![Slate Esmeralda Admin](/docs/assets/appearance-3.0/combos/slate-emerald-admin.png) | ![Slate Esmeralda Docs](/docs/assets/appearance-3.0/combos/slate-emerald-docs.png) |
| **Midnight + Ciano**            | ![Midnight Ciano Workspace](/docs/assets/appearance-3.0/combos/midnight-cyan-workspace.png)  | ![Midnight Ciano Admin](/docs/assets/appearance-3.0/combos/midnight-cyan-admin.png)  | ![Midnight Ciano Docs](/docs/assets/appearance-3.0/combos/midnight-cyan-docs.png)  |
| **Stone + Âmbar**               | ![Stone Âmbar Workspace](/docs/assets/appearance-3.0/combos/stone-amber-workspace.png)       | ![Stone Âmbar Admin](/docs/assets/appearance-3.0/combos/stone-amber-admin.png)       | ![Stone Âmbar Docs](/docs/assets/appearance-3.0/combos/stone-amber-docs.png)       |
| **Studio + Neutro**             | ![Studio Neutro Workspace](/docs/assets/appearance-3.0/combos/studio-neutral-workspace.png)  | ![Studio Neutro Admin](/docs/assets/appearance-3.0/combos/studio-neutral-admin.png)  | ![Studio Neutro Docs](/docs/assets/appearance-3.0/combos/studio-neutral-docs.png)  |

## Admin Center 4.0

O Admin Center 4.0 oferece uma interface administrativa aprimorada com controles avançados.

### Navegação autônoma

A navegação do Admin Center funciona independentemente do workspace principal, permitindo acesso rápido a configurações críticas sem interromper a apresentação em andamento.

### Identidade visual institucional

Em **Identidade visual**, administradores autorizados definem os padrões compartilhados do workspace: família de tema padrão, modo padrão e cor institucional. A seção apresenta a prévia do padrão e explica a precedência; as alterações exigem RBAC administrativo server-side, geram evento de auditoria e não substituem escolhas pessoais explícitas.

### Usuários, perfis e matriz RBAC

O Admin Center 4.0 gerencia usuários, os perfis de sistema semeados e perfis personalizados pela Matriz de Permissões do RBAC dinâmico:

| Perfil        | Escopo    | Resumo                                                                         |
| :------------ | :-------- | :----------------------------------------------------------------------------- |
| **admin**     | Global    | Todas as permissões, incluindo IAM, perfis, configurações, módulos e auditoria |
| **organizer** | Workspace | Cria/opera atividades do evento e exporta resultados                           |
| **host**      | Sessão    | Opera apresentações, quizzes, sorteios e corridas de mascotes                  |
| **moderator** | Sessão    | Modera Q&A/nuvens de palavras e gerencia inscrições de sorteios                |
| **viewer**    | Workspace | Apresentações e exportações de resultados somente leitura                      |

Perfis personalizados podem combinar permissões do Registro de Permissões; templates como `mc`, `presenter`, `volunteer`, `moderator` e `tech-operator` estão disponíveis como ponto de partida. Funções de sessão como apresentador ou participante não são perfis IAM de sistema.

### Segurança

Políticas ativas incluem:

- Isolamento por workspace: overrides não contornam bloqueios globais nem Kill Switches.
- Proteção de módulos essenciais: módulos `settings`, `feature_flags` e `auth` não podem ser desativados acidentalmente.
- Políticas impostas para operações críticas.

### Module Manager

Controle de disponibilidade em tempo real, estágios de maturidade, overrides por workspace e histórico completo de auditoria.

O Module Manager 3.0 organiza a administração em cinco abas: **Visão geral**, **Engajamento ao vivo**, **Negócios**, **Plataforma** e **Núcleo do sistema**. A visão geral mostra disponibilidade e maturidade reais, componentes protegidos, sessões ativas e alertas operacionais. As abas de domínio expõem a árvore hierárquica com filtros combináveis de maturidade, disponibilidade, tipo de recurso e estado efetivo.

Cada recurso abre em **Configurar**, com abas internas de visão geral, features, dependências, acesso e histórico. Mudanças de disponibilidade que possam interromper dependentes ou sessões ativas exibem confirmação de impacto antes da persistência. Componentes críticos permanecem protegidos por RBAC server-side e regras de kill switch.

As abas sincronizam com `?tab=` e com a preferência local `meetstack_module_manager_tab`, suportando deep links, refresh e navegação para frente/voltar sem perder contexto.

| Estágio de maturidade | Descrição          |
| :-------------------- | :----------------- |
| **PLANNED**           | Planejado          |
| **DEVELOPMENT**       | Em desenvolvimento |
| **ALPHA**             | Alfa               |
| **BETA**              | Beta               |
| **STABLE**            | Estável            |
| **DEPRECATED**        | Descontinuado      |

### Infraestrutura

Status em tempo real de Fastify, PostgreSQL, Redis e Storage.

### Dados e recuperação

Procedimentos de backup, restauração e recuperação de desastres para garantir integridade dos dados.

### Auditoria

Histórico completo de alterações com rótulos de ação e filtros por módulo, ação ou usuário. Todas as operações administrativas são registradas e podem ser revertidas.

| Ação                           | Descrição                              |
| :----------------------------- | :------------------------------------- |
| **WORKSPACE_SETTINGS_UPDATED** | Configurações do workspace atualizadas |
| **CREATED**                    | Configuração criada                    |
| **UPDATED**                    | Configuração atualizada                |
| **ENABLED**                    | Funcionalidade ativada                 |
| **DISABLED**                   | Funcionalidade desativada              |
| **ROLLED_BACK**                | Alteração revertida                    |

As feature flags são gerenciadas no painel e afetam apenas a camada de apresentação, não a lógica de domínio subjacente.
