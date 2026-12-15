# Matriz RBAC e Catálogo de Permissões — MeetStack v0.2.x

**Roles de Sistema (`is_system = true`):** `ADMIN`, `ORGANIZER`, `HOST`, `MODERATOR`, `VIEWER`  
**Identidade Pública:** `PUBLIC_PARTICIPANT` (não é usuário administrativo; sessão limitada à participação via QR Code/código).  
**Roles Personalizadas:** Suportadas via `roles` + `role_permissions`, restritas ao catálogo abaixo e sujeitas a proteção anti-escalação.

---

## 1. Catálogo Granular de Permissões (`recurso.ação`)

| Módulo / Domínio         | Permissão                | Descrição                                                                                                     | `ADMIN` | `ORGANIZER` |   `HOST`    | `MODERATOR` | `VIEWER` |  `PUBLIC`   |
| ------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------- | :-----: | :---------: | :---------: | :---------: | :------: | :---------: |
| **IAM & Usuários**       | `users.read`             | Listar e visualizar usuários                                                                                  |   ✅    |     ❌      |     ❌      |     ❌      |    ❌    |     ❌      |
| **IAM & Usuários**       | `users.manage`           | Criar, editar, ativar/desativar, resetar senha e revogar sessões                                              |   ✅    |     ❌      |     ❌      |     ❌      |    ❌    |     ❌      |
| **IAM & Roles**          | `roles.read`             | Visualizar roles e permissões                                                                                 |   ✅    |     ❌      |     ❌      |     ❌      |    ❌    |     ❌      |
| **IAM & Roles**          | `roles.manage`           | Criar/editar/excluir roles personalizadas e atribuir permissões                                               |   ✅    |     ❌      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Auditoria**            | `audit.read`             | Consultar trilha administrativa e métricas internas                                                           |   ✅    |     ❌      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Sistema**              | `settings.manage`        | Alterar configurações globais/workspace, SMTP, URLs                                                           |   ✅    |     ❌      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Sistema**              | `modules.manage`         | Habilitar/desabilitar módulos, feature flags e kill switches                                                  |   ✅    |     ❌      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Presentations**        | `presentations.create`   | Criar/importar decks (Slidev, PDF, PPTX, URL) e iniciar sessões                                               |   ✅    |     ✅      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Presentations**        | `presentations.read`     | Visualizar decks, histórico e configurações de sessão                                                         |   ✅    |     ✅      | ✅ (escopo) | ✅ (escopo) |    ✅    |     ❌      |
| **Presentations**        | `presentations.update`   | Editar slides, notas do orador e links do deck                                                                |   ✅    |     ✅      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Presentations**        | `presentations.delete`   | Excluir decks ou encerrar/excluir sessões                                                                     |   ✅    |     ✅      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Presentations**        | `presentations.operate`  | Controlar palco: navegar slides, blackout, pointer, timer, liberar links, abrir/fechar enquete                |   ✅    |     ✅      | ✅ (escopo) |     ❌      |    ❌    |     ❌      |
| **Presentations**        | `presentations.moderate` | Moderar Q&A (aprovar, ocultar, destacar, responder perguntas)                                                 |   ✅    |     ✅      | ✅ (escopo) | ✅ (escopo) |    ❌    |     ❌      |
| **Live Quiz**            | `quiz.create`            | Criar/duplicar quizzes e perguntas                                                                            |   ✅    |     ✅      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Live Quiz**            | `quiz.manage`            | Editar, publicar, arquivar, excluir quizzes e sessões                                                         |   ✅    |     ✅      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Live Quiz**            | `quiz.operate`           | Iniciar sessão, avançar perguntas, revelar respostas, pódio                                                   |   ✅    |     ✅      | ✅ (escopo) |     ❌      |    ❌    |     ❌      |
| **Word Cloud**           | `wordcloud.manage`       | Criar, editar, publicar, arquivar e excluir nuvens de palavras                                                |   ✅    |     ✅      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Word Cloud**           | `wordcloud.moderate`     | Moderar/remover palavras e controlar submissões ao vivo                                                       |   ✅    |     ✅      | ✅ (escopo) | ✅ (escopo) |    ❌    |     ❌      |
| **Live Draw**            | `raffle.manage`          | Criar/configurar sorteios, abrir/fechar inscrições, desqualificar                                             |   ✅    |     ✅      |     ❌      | ✅ (escopo) |    ❌    |     ❌      |
| **Live Draw**            | `raffle.operate`         | Executar sorteio CSPRNG e revelar vencedores no telão                                                         |   ✅    |     ✅      | ✅ (escopo) |     ❌      |    ❌    |     ❌      |
| **Mascot Racer**         | `racer.manage`           | Criar/editar/excluir corridas e configurações                                                                 |   ✅    |     ✅      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Mascot Racer**         | `racer.operate`          | Iniciar Ready Check, largada e controle da corrida                                                            |   ✅    |     ✅      | ✅ (escopo) |     ❌      |    ❌    |     ❌      |
| **CRM (Beta/Disabled)**  | `crm.manage`             | Acessar/gerenciar contatos, organizações, patrocínios e CSV                                                   |   ✅    |     ❌      |     ❌      |     ❌      |    ❌    |     ❌      |
| **Exportação**           | `results.export`         | Exportar resultados, leaderboards, ganhadores e relatórios                                                    |   ✅    |     ✅      |     ❌      |     ❌      |    ✅    |     ❌      |
| **Participação Pública** | `public.participate`     | Ingressar via QR Code, votar em quiz/enquete, enviar palavra/pergunta/reação, inscrever-se em sorteio/corrida |   ✅    |     ✅      |     ✅      |     ✅      |    ✅    | ✅ (sessão) |

---

## 2. Regras de Compatibilidade e Escopo

- **Escopo `(escopo)`:** Para `HOST` e `MODERATOR`, a permissão é avaliada em conjunto com a sessão/workspace atribuído ou com um `hostToken` válido e não revogado emitido para aquela sessão específica.
- **Stage View (`/stage/:code`):** O telão autenticado (ou aberto com token de palco escopado) pode carregar o deck completo para cache offline local-first sem expor `speakerNotes`; já a rota pública da plateia (`/api/presentations/:code/deck` ou `/public`) recebe **apenas** slides já exibidos (`<= currentSlideIndex`) e links já liberados.
- **Participante Público (`PUBLIC`):** Nunca redirecionado para `/login`. Nunca tem acesso a notas do orador, slides futuros, endpoints de gestão ou eventos de controle de palco.
