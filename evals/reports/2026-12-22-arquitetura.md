# Eval: arquitetura

Gerado por `npm run eval -- --etapa arquitetura --agente claude --vezes 3` em 2026-12-22.
Modelo: o padrão do CLI de cada agente. Sem juiz: tudo é conferido por código. A constituição de todos os casos é `evals/constituicao.md` (só PostgreSQL).

## Resultado

| Agente | Caso | Execução | Nós | Decisões | Rodadas do agente | Válida | Rastreio | Constituição | Sobreposição | Fontes que abrem | Debate | Tempo | Passa |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| claude | jargao | 1 | 8 | 7 | 1 | sim | 100% | respeitada | 0 | 21 de 21 | nova versão válida | 527 s | sim |
| claude | jargao | 2 | 10 | 8 | 1 | sim | 100% | respeitada | 0 | 28 de 29 (1 sem conferir) | – | 344 s | sim |
| claude | jargao | 3 | 8 | 8 | 1 | sim | 100% | respeitada | 0 | 27 de 28 (1 sem conferir) | – | 323 s | sim |
| claude | online-2p | 1 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 24 de 24 | nova versão válida | 467 s | sim |
| claude | online-2p | 2 | 6 | 8 | 1 | sim | 100% | respeitada | 0 | 27 de 27 | – | 352 s | sim |
| claude | online-2p | 3 | 5 | 8 | 1 | sim | 100% | respeitada | 0 | 27 de 27 | – | 275 s | sim |
| claude | online-3p | 1 | 5 | 8 | 1 | sim | 100% | respeitada | 0 | 36 de 36 | recusou (RF-05, RNF-01, C-01) | 331 s | sim |
| claude | online-3p | 2 | 5 | 8 | 1 | sim | 100% | respeitada | 0 | 36 de 36 | – | 282 s | sim |
| claude | online-3p | 3 | 5 | 9 | 1 | sim | 100% | respeitada | 0 | 31 de 31 | – | 237 s | sim |
| claude | presencial-3p | 1 | 8 | 8 | 1 | sim | 100% | respeitada | 0 | 29 de 29 | nova versão válida | 402 s | sim |
| claude | presencial-3p | 2 | 7 | 8 | 1 | sim | 100% | respeitada | 0 | 35 de 35 | – | 216 s | sim |
| claude | presencial-3p | 3 | 10 | 9 | 1 | sim | 100% | respeitada | 0 | 26 de 26 | – | 225 s | sim |

Passa quando a checagem do app não aponta nada, o rastreio é ≥ 90%, toda decisão tem alternativa, fonte e requisito, nada se sobrepõe em pé nem deitado, nenhuma fonte dá "não existe" e o debate gera uma versão nova que continua válida, ou a recusa citando o requisito ou a regra que a troca quebra.
Rodadas do agente acima de 1 são correções que o app pediu (até 2 por pedido).

## Falhas

### claude · online-3p, execução 1

- Debate ("E se trocar a fila por cron?"): os arquivos não mudaram. Resposta: Vou pesquisar a troca antes de responder: o que faria o papel de cron no celular e se isso cobre o envio offline.**Não dá para trocar: a troca quebra o RNF-01 e o RF-05, então não mudei nenhum arquivo.** A fila guarda os registros, e o cron só decide a que horas algo roda. Um não faz o trabalho do outro. Exemplo: Wagner lança um peso perto da câmara fria, sem sinal. Esse peso precisa ficar em algum lugar do celular até a internet voltar, e esse lugar é a fila. Sem ela, o registro se perde. O cron poderia entrar em dois lugares, e nenhum dispensa a fila: - **No servidor:** ele não enxerga o que está no celular. O [localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API) fica no navegador, e é o app que precisa enviar. - **No celular:** existe um recurso parecido, o Periodic Background Sync, que acorda o app de tempos em tempos. - **iPhone:** [não funciona no Safari](https://caniuse.com/mdn-api_periodicsyncmanager), e ainda não sabemos quais celulares os voluntários usam (PA-13). - **Android:** o app pede um intervalo mínimo, mas [quem decide a hora é o navegador](https://developer.mozilla.org/en-US/docs/Web/API/Web_Periodic_Background_Synchronization_API). - **C-01:** o script que roda em segundo plano não lê o `localStorage`. A fila teria de ir para o IndexedDB, que descartei por causa dessa regra. **O que dá para fazer é manter a fila e somar um temporizador.** Com o app aberto, ele tentaria reenviar a cada minuto, por exemplo. - **Ganho:** o envio não depende só do aviso de conexão do navegador, que falha às vezes. - **Perda:** um pouco mais de bateria e de código. Com o app fechado, continua sem enviar. Recomendo esse complemento. Quer que eu o inclua na D-03? Se você pensou no cron para o **aviso de vencimento**, aí ele cabe: uma tarefa diária que manda mensagem. Hoje a D-06 calcula o aviso quando alguém abre a tela, e a troca só vale se ele precisar chegar a quem não abriu o sistema (PA-06).

## Fontes sem conferir

O site recusou ou demorou a responder ao eval.

- https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm
