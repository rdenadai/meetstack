---
id: capacity-and-limitations
title: "Capacidade e Limitações — MeetStack v0.2.0"
description: "Declaração explícita de limites de capacidade, desempenho homologado e status de homologação."
category: infrastructure
order: 5
locale: pt-BR
slug: capacity-and-limitations
keywords: ["capacity-and-limitations", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/capacity-and-limitations.md
visibility: public
---

# Capacidade e Limitações — MeetStack v0.2.0

Declaração explícita de capacidade validada, evidência de desempenho e limitações conhecidas.

## Status de homologação

- **Capacidade validada:** 100 participantes simultâneos em workload misto nos cinco módulos ao vivo durante o soak test R5.
- **Não validado:** 500 participantes simultâneos (500-VU). Não declare capacidade garantida para 500 participantes; qualquer extrapolação exige nova campanha de homologação no hardware e topologia alvo.
- **Estado da release:** `v0.2.0` é um candidato homologado localmente com veredito **GO WITH RESERVATIONS**, não publicado.

## Evidência do soak R5 (100 participantes)

Resultados registrados para o candidato homologado:

| Métrica                           | Resultado     |
| :-------------------------------- | :------------ |
| Janela efetiva de steady state    | 120 minutos   |
| Participantes simultâneos         | 100           |
| Total de operações HTTP           | 44,644        |
| Erros                             | 0             |
| Latência HTTP p95                 | 89,37 ms      |
| Entrega realtime                  | 9.440 / 9.440 |
| Crescimento de memória pós-warmup | +15,85%       |

O workload foi distribuído entre Live Quiz, Word Cloud, Live Raffle, Mascot Racer e sessões do Core. Esses números descrevem o ambiente de referência R5 e não podem ser reutilizados como comprovação para código modificado ou hardware diferente.

## Limitações conhecidas

- **API de instância única:** réplicas horizontais da API não são suportadas na arquitetura validada.
- **Quiescência de backup/restore:** backups consistentes exigem parar escritas ou uma janela de manutenção entre PostgreSQL, S3/RustFS e stores JSON.
- **Sem transações distribuídas** entre PostgreSQL, RustFS/S3 e stores JSON locais.
- **Dependências externas:** embeds Google Slides/Canva, S3 externo e Cloudflare Tunnel dependem de disponibilidade de terceiros/internet. O modo offline cobre o cache de deck do StageView e a continuidade do cronômetro, não a interação realtime da plateia.
- **Reservas de release:** risco residual da imagem base opcional `cloudflared`, débito de fixture pré-IAM em `apps/api/test/presentation-import.test.ts` e execução remota pendente do GitHub Actions permanecem registrados nas release notes.
- **Recursos de escala/streaming** (replicação multi-região, escala horizontal) não fazem parte da `v0.2.0`.

## Recomendações operacionais

- Para eventos de até 100 participantes, use um notebook/servidor recente na LAN do local com Docker Compose em modo local-first e valide rede/acesso por QR com antecedência.
- Para eventos acima do envelope validado, planeje um teste de capacidade dedicado e revisão de arquitetura antes de assumir números.
- Monitore `/health` da API, saúde dos containers (`make infra-status`), latência, taxa de erro e saúde de storage/PostgreSQL durante os eventos.
