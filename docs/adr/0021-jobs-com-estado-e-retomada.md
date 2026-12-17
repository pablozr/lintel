# 0021. Trabalho longo é um job com estado salvo e retomada

Estado: aceita
Data: 2026-12-17

## Contexto
Algumas tarefas levam minutos ou horas: a passada final da transcrição pode durar quase o tempo da reunião (ADR-0009), e uma execução de agente pode levar minutos. O usuário vai fechar o app, desligar o notebook ou ver o app cair no meio. Sem estado salvo, o trabalho recomeça do zero ou fica pela metade sem aviso.

## Decisão
- `platform/jobs`: uma fila durável no SQLite. Cada job tem tipo, entrada, estado (`na-fila`, `rodando`, `pausado`, `falhou`, `pronto`), progresso e um **checkpoint** em JSON, gravado pelo próprio job.
- Cada tipo de job define até onde dá para retomar:
  - **transcrição:** o checkpoint é o último trecho de fala (do VAD) já transcrito e diarizado; ao retomar, continua do trecho seguinte;
  - **execução de agente:** o checkpoint é o id da sessão do provedor; ao retomar, a sessão continua com "continue de onde parou" e o diff da etapa é conferido (ADR-0020).
- Ao abrir, o app lista os jobs que estavam `rodando` e os retoma. Se um job falhar três vezes seguidas, ele fica `falhou` com o erro visível e um botão "tentar de novo".
- Fechar o app com um job rodando pergunta: "continuar depois" (pausa e retoma ao abrir) ou "cancelar".
- Os casos de uso usam um port `JobQueue`; só o adapter conhece o SQLite.

## Alternativas consideradas
- Recomeçar do zero: em notebook fraco, perder 40 min de transcrição por um fechamento é inaceitável.
- Temporal, BullMQ ou similares: servidor ou Redis para um app de um usuário.

## Consequências
- O SQLite passa a guardar os jobs, que não se reconstroem a partir da pasta (ADR-0008). Perder o SQLite perde só a fila; o usuário roda as etapas de novo.
- Todo job precisa ser idempotente a partir do checkpoint: rodar de novo o mesmo trecho não pode duplicar falas.
