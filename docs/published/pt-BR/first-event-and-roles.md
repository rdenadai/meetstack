---
id: first-event-and-roles
title: "Primeiro Evento e Papéis"
description: "Guia rápido do primeiro evento no MeetStack e dos papéis envolvidos."
category: getting-started
order: 3
locale: pt-BR
slug: first-event-and-roles
keywords: ["first-event-and-roles", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/first-event-and-roles.md
visibility: public
---

# Primeiro Evento e Papéis

Guia rápido do seu primeiro evento no MeetStack e dos papéis envolvidos.

## Criando sua primeira sessão

1. Conclua o assistente de configuração inicial e entre como administrador em `http://localhost:3000`.
2. Abra o workspace e escolha uma ferramenta: **Live Presentations**, **Live Raffle**, **Live Quiz**, **Word Cloud** ou **Mascot Racer**.
3. Crie a atividade, inicie uma sessão ao vivo e copie ou exiba o código de 6 caracteres / QR Code gerado.
4. Abra o telão no projetor e controle-o pela visão remota do apresentador ou painel do host.
5. Compartilhe o link ou QR Code com os participantes; eles entram pelo navegador do celular sem instalar aplicativo.

## Papéis no MeetStack

### Papéis de sistema IAM

| Papel         | Escopo    | Uso típico                                                                         |
| :------------ | :-------- | :--------------------------------------------------------------------------------- |
| **admin**     | Global    | Administração da plataforma, IAM/RBAC, configurações, módulos e auditoria          |
| **organizer** | Workspace | Cria e gerencia apresentações, quizzes, sorteios, nuvens de palavras e exportações |
| **host**      | Sessão    | Opera apresentações, quizzes, sorteios e corridas ao vivo                          |
| **moderator** | Sessão    | Modera Q&A e nuvens de palavras, gerencia inscrições de sorteios                   |
| **viewer**    | Workspace | Acesso somente leitura a apresentações e exportações de resultados                 |

Administradores podem criar **perfis personalizados** com um subconjunto de permissões do Registro de Permissões. Templates como `mc`, `presenter`, `volunteer`, `moderator` e `tech-operator` estão disponíveis como ponto de partida.

### Papéis de sessão

- **Organizador / Host**: prepara o conteúdo, inicia sessões e opera os controles.
- **Apresentador**: usa o **Controle remoto** no celular para navegar slides, ativar Laser/Holofote/Blackout, abrir enquetes, moderar **Perguntas ao vivo** e publicar **Links & Materiais**.
- **Participante (Plateia)**: entra via QR Code ou link compartilhado (`/session/:code`, `/raffle/:code`, `/interactions/session/:code`, `/racer/join`) para acompanhar slides, reagir, votar, enviar perguntas, responder quizzes, enviar palavras ou entrar em sorteios.
- **Telão**: visão do projetor com tipografia de alto contraste e slides em cache para resiliência offline.

## Jornada do evento

1. **Preparação**: configure módulos, crie o conteúdo e teste as visões de telão e controle remoto.
2. **Abertura**: inicie a sessão e compartilhe o código da sala ou QR Code.
3. **Condução**: o apresentador avança o conteúdo enquanto os participantes interagem em tempo real.
4. **Encerramento**: encerre envios ou finalize a sessão pela tela de controle.

## Integração com QR Code

O QR Code é gerado localmente para sessões ativas e aponta para a URL pública/LAN configurada. Participantes também podem informar o código curto ou link da sessão caso o acesso à câmera não esteja disponível.
