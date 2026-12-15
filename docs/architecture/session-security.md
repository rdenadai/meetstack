# URLs e isolamento de sessões

## Contrato para navegação

`GET /api/sessions/:code` informa o `toolId` canônico. O cliente deve resolver a ferramenta antes de montar a interface. Erro de rede ou `404` em uma ferramenta não significa que a sessão pertence à outra. `/remote/:code` é controle de apresentação; códigos de sorteio não devem abrir esse controle.

URLs compartilháveis não contêm credenciais:

- `/session/:code`: participante/plateia; destino do QR Code.
- `/stage/:code`: telão.
- `/remote/:code`: controle; exige token por entrada explícita ou armazenamento local do organizador. Não transportar tokens por query ou fragmento.

`GET /api/sessions/:code/endpoint` retorna `{code,toolId,mode,url,isPublic,isLan,qrAvailable,message,qrSvg}`. O QR codifica somente a URL de participante. Sem endereço configurado, `url` e `qrSvg` são `null`. Código inválido retorna `400`; sessão inexistente/expirada, `404`; configuração insegura/infra indisponível, `503`; quota excedida, `429`.

A resolução usa `TUNNEL_MODE`, `PUBLIC_URL`, `TUNNEL_URL` e `LAN_URL` através de `PublicUrlResolver`. Não usa cabeçalhos `Host` ou `Forwarded`. Origens públicas devem ser HTTPS sem credenciais, path, query ou fragmento. LAN é uma opção explícita do operador, marcada `isLan`, e não é anunciada como pública. O endpoint tem rate limiting e `Cache-Control: no-store`.

## HTTP e sockets

Apresentações usam `/api/presentations/:code/{public,admin,deck,nav,blackout,timer,links,reactions,end}`. `/api/presentations/sessions` apenas cria uma sessão: recebe `{deckId}` e Bearer do proprietário do deck. A resposta fornece um token distinto, pertencente à sessão. O client TypeScript também aceita `createSession(deck)`, compondo criação de deck e sessão com tokens reais; erros permanecem erros.

O namespace `/presentations` autentica `{code,role,hostToken?}` no handshake. Roles aceitos: `host`, `stage`, `audience`. Campos desconhecidos são rejeitados. O namespace raiz atende sorteios com roles `host`, `screen`, `participant`. Códigos da ferramenta errada são recusados antes de ingressar nas salas. O cliente nunca escolhe uma sala diretamente; eventos `join` e `presentation:join` não concedem acesso.

Salas de apresentação: `presentation:<code>` e sufixos de role. Sorteios: `session:<code>` e `session:<code>:host`. Somente hosts autenticados recebem notas de orador. Mutação administrativa é HTTP autorizada; não há comandos administrativos recebidos por Socket.IO. Repositories verificam o tipo canônico da sessão ao carregar dados, inclusive em memória.

## Verificação e escopo

`apps/api/test/session-security.test.ts` exercita HTTP e Socket.IO reais, o client TypeScript usado pelo frontend, códigos trocados, roles inválidos, tentativa de ingresso em sala de host e projeções públicas sem tokens/notas. Também confere QR contra origem configurada e cabeçalhos forjados. O teste PostgreSQL `session-domain-guards.test.ts` cobre registros legados ligados à ferramenta incorreta.

Os arquivos TSX são mantidos pela track frontend. A auditoria identificou links antigos com `?token=`, roteamento por tentativa de endpoint inexistente e criação simulada de sessão após falha. Essas correções precisam ser verificadas nos testes E2E da integração; os testes de backend não comprovam sua remoção da interface.

## Quiz e Word Cloud

Os módulos estão em `modules/live-interactions`. As páginas `/tools/live-quiz` e `/tools/word-cloud` mantêm a URL durante o login. `EngagementAccess` consulta `GET /api/auth/me` e `GET /api/auth/me/permissions?workspaceId=default` antes de montar o painel. O escopo corresponde ao workspace atribuído pelo middleware de sessão. A troca obrigatória usa `POST /api/auth/change-password`. O cliente compartilhado usa cookie da mesma origem e envia `x-csrf-token` nas alterações privadas. A sessão é reavaliada ao recuperar foco e a cada minuto na página visível.

| Cliente e rota sob `/api`                                                                                                                                                                                                             | Permissão e escopo                                                                                                                                | Resposta de sucesso                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `quiz-client` em `quizzes`, `metrics`, `:id`, `validate`, `publish`, `archive`, `restore`, perguntas, rodadas e histórico                                                                                                             | `quiz.manage`, proprietário ou admin no workspace                                                                                                 | 200 com coleção, métricas, definição ou mudança. Sessão criada com 201 |
| POST `quizzes`, `import`, `:id/questions` e duplicações                                                                                                                                                                               | `quiz.create`, com propriedade verificada nos recursos existentes                                                                                 | 201 com recurso criado                                                 |
| `word-cloud-client` em `word-clouds`, `metrics`, `:id`, `duplicate`, `publish`, `archive`, `restore` e `:id/sessions`                                                                                                                 | `wordcloud.manage`, proprietário ou admin no workspace                                                                                            | 200 para consulta e edição, 201 para criação                           |
| `quiz-sessions` e `:id/{recover,force-close,start,start-countdown,start-question,pause,resume,close-question,reveal-answer,leaderboard,next,finish,cancel,lock-join,podium/:action,participants/:id/remove,responses/:id/correction}` | `quiz.manage` na listagem, `quiz.operate` no controle com credencial da sessão. Recuperação e encerramento forçado admitem admin conforme serviço | Estado ou histórico                                                    |
| `word-cloud-sessions/:id` e `open,pause,resume,close,reveal,hide,next,finish,visualization,responses/:id/moderation,terms/merge`                                                                                                      | `wordcloud.moderate` e token do host da sessão                                                                                                    | Estado atualizado                                                      |
| GET `results`, `analytics` e `leaderboard` do Quiz ou `results` da nuvem                                                                                                                                                              | `quiz.operate` ou `wordcloud.moderate`, com propriedade ou credencial válida. Quiz exige host durante o suspense                                  | Resultados                                                             |
| GET `export` da definição de Quiz ou da sessão                                                                                                                                                                                        | `results.export` com verificação do recurso. As rotas de sessão admitem delegação por token do host quando não há cookie IAM                      | JSON ou CSV conforme formato                                           |
| `public/{quiz-sessions,word-cloud-sessions}/:code`, `join`, `:id/state`, `:id/answers` ou `:id/responses`                                                                                                                             | Sem IAM. Estado personalizado e envios exigem participante e token da sessão                                                                      | Projeção pública, entrada 201, resposta Quiz 200 ou palavra 201        |

As operações administrativas usam HTTP. Nos namespaces `/quiz` e `/wordcloud`, o host apresenta cookie IAM e token da sessão. O servidor deriva as salas do papel e da sessão verificados. O telão usa `screen` e só o telão informa `quiz:stage:audio`. Os eventos de saída estão em `QuizEvents` e `WordCloudEvents` de `packages/contracts/src/interactions.ts`. A interface do Quiz usa `useQuizRealtime` com consulta HTTP de contingência. As vistas da nuvem consultam HTTP periodicamente. O teste `apps/api/test/engagement-access.test.ts` abre conexões reais nos dois namespaces.

Sem cookie, as listagens retornam 401 e o painel oferece login. Falta de permissão retorna 403. Indisponibilidade 503 oferece nova tentativa. Só uma consulta bem-sucedida pode exibir a coleção vazia.
