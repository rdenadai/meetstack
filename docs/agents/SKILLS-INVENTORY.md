# Skills Inventory

## Complete Inventory

This is the complete inventory of all installed UI/UX design skills in the workspace.

### thinkui

- **Origin**: https://thinkui.xyz
- **Version**: 1.0.0 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Research de referências visuais, identificação de padrões modernos de interface, análise de componentes e interações, apoio à tomada de decisões de design, identificação de interfaces genéricas.

### thinkui-anti-slop

- **Origin**: Dionisselami/thinkui
- **Version**: 1.0.0 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Para evitar que agentes de IA enviem UI genérico. Cada decisão de design é fundamentada em capturas de tela reais, depois passa por uma porta de acabamento antes de ser considerada concluída.

### uizze (parent package / metapackage)

- **Origin**: uizze/uizze
- **Version**: 1.0.0 (as installed, metapackage)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Mother package that provides UI/UX design capabilities. This is a metapackage — it does not create a standalone directory. Installs sub-skills automatically.
- **Status**: Installed as metapackage. Sub-skills installed separately below.
- **Installed Sub-skills**:
  - `uizze-ui` ✓ (official Uizze skill)
  - `ui-design` ✓ (web and mobile interface design)
  - `ui-radar` ✓ (UI research and comparison)
  - `image-to-ui` ✓ (screenshot-to-UI recreation)

### uizze-ui

- **Origin**: uizze/uizze
- **Version**: 1.0.0 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: A skill oficial da Uizze para construir e melhorar UI/UX. Trabalha com o código e ativos do projeto, e usa uizze.com para exemplos de apps reais, design systems, fontes licenciadas, ícones e recursos de interação.

### uizze-ui-design

- **Origin**: uizze/uizze
- **Version**: 1.0.0 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Design, build, ou melhorar interfaces web e móveis usando exemplos reais de produtos da UIZZE's 800,000+ telas web e iOS. Use para UI design, UX design, frontend ou design web, layouts responsivos, design systems, redesigns, polimento visual, crítica de interface, e requests like "make this UI better".

### uizze-ui-radar

- **Origin**: uizze/uizze
- **Version**: 1.0.0 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Encontrar e comparar exemplos reais de UI da UIZZE's 800,000+ telas web e iOS. Use para inspiração de UI, pesquisa de UI, referências de design, apps comparáveis, user flows, layouts, navegação, componentes, estados de interação, e padrões de produto antes de desenhar ou redesenhar uma interface.

### uizze-image-to-ui

- **Origin**: uizze/uizze
- **Version**: 1.0.0 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Recriar uma imagem, screenshot ou mockup como uma implementação UI 1:1. Match the reference rather than redesigning it, then render and compare the result to correct visible differences.

### outclass-design

- **Origin**: https://outclass.design
- **Version**: 1.0.0 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Prototipação, exploração de conceitos visuais, wireframes, redesign de interfaces, exploração de alternativas de layout, design de aplicações web e mobile. Trate Outclass como integração opcional de design, não como engine obrigatória para todas as tarefas frontend.

### impeccable

- **Origin**: npx impeccable install
- **Version**: 0.1.36 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Auditoria visual, crítica de design, refinamento estético, consistência visual, acessibilidade, responsividade, performance visual, microinterações, identificação de AI slop. Avalie recursos compatíveis com cada agente. Não habilite hooks automáticos, telemetria ou execução de binários adicionais sem análise e autorização específica.

### design-taste-frontend

- **Origin**: Leonxlnx/taste-skill
- **Version**: 2.5.1 (as installed)
- **Agents**: Antigravity, Codex, OpenCode
- **Purpose**: Direção estética, composição visual, tipografia, espaçamento, hierarquia, microinterações, animações, identificação de padrões genéricos. Não aplique regras específicas de landing pages indiscriminadamente em dashboards, sistemas administrativos ou aplicações operacionais.

## Directory Structure

```
workspace/
├── .agents/
│   └── skills/
│       ├── thinkui/
│       ├── thinkui-anti-slop/
│       ├── uizze/
│       ├── uizze-ui/
│       ├── uizze-ui-design/
│       ├── uizze-ui-radar/
│       ├── uizze-image-to-ui/
│       ├── outclass-design/
│       ├── impeccable/
│       ├── design-taste-frontend/
│       └── ui-ux-orchestrator/
├── .claude/
│   └── skills/
├── docs/
│   └── agents/
│       ├── UI-UX-SKILLS.md
│       └── SKILLS-INVENTORY.md
├── scripts/
│   └── skills/
│       ├── install-ui-skills.sh
│       ├── update-ui-skills.sh
│       ├── verify-ui-skills.sh
│       ├── sync-ui-skills.sh
│       └── remove-ui-skills.sh
└── AGENTS.md
```

## Installation Verification

### Smoke Test

Execute um smoke test não destrutivo, solicitando que cada agente identifique as skills adequadas para uma tarefa hipotética de melhoria de dashboard.

### Validation States

- **PASS**: Todas as skills descobertas e funcionando
- **PARTIAL**: Algumas skills instaladas mas com limitações
- **FAIL**: Skills críticas ausentes ou conflitantes
- **NOT INSTALLED**: Skill não encontrada
- **REQUIRES AUTHENTICATION**: Skill requires external auth
- **REQUIRES RESTART**: Sessão necessária após instalação
- **NOT VERIFIED**: Não foi possível verificar

### Overall Classification

- **GO**: Todas as skills críticas instaladas e verificadas
- **GO WITH RESERVATIONS**: Skills críticas instaladas mas com limitações conhecidas
- **NO-GO**: Skills críticas ausentes ou conflitantes não resolvidos

## Maintenance Scripts

### install-ui-skills.sh

Instala todas as skills UI/UX obrigatórias pela primeira vez ou após limpeza.

### update-ui-skills.sh

Atualiza todas as skills UI/UX para as versões mais recentes.

### verify-ui-skills.sh

Verifica o estado de todas as skills e classifica como PASS/PARTIAL/FAIL.

### sync-ui-skills.sh

Sincroniza skills de node_modules para os diretórios dos agentes.

### remove-ui-skills.sh

Remove todas as skills UI/UX instaladas.
