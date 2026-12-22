# 0002. Disparar a sincronização pelo JobScheduler do Android

Estado: aceita  
Data: 2026-12-22

## Contexto

Quando a conexão volta, os pedidos gravados precisam subir sem o vendedor apertar botão (RF-02). O estoque e os demais dados do aparelho vêm da última sincronização (RF-07). A C-01 também vale para as bibliotecas do app, e o agendador não pode guardar suas tarefas em SQLite. O JobScheduler é parte do Android e guarda as tarefas em XML.

## Decisão

Ao gravar um pedido, o app agenda uma tarefa no JobScheduler. A tarefa exige rede, volta depois de reiniciar o aparelho e tenta de novo com espera crescente. A mesma rotina roda ao abrir o app, para cobrir os casos em que o sistema removeu a tarefa. A rotina envia os pedidos pendentes e baixa os dados novos. O arquivo do pedido só sai da pasta de pendentes depois da confirmação do servidor.

## Alternativas consideradas

- WorkManager, a biblioteca usual para isso: A documentação diz que ele guarda as tarefas num banco SQLite interno, que a C-01 proíbe.
- Background Sync, do navegador: Não funciona em WebView nem no Firefox, e o navegador decide quando tentar de novo.
- Enviar só com o app aberto: O vendedor teria que lembrar de abrir o app, o que fere o RF-02.

## Consequências

- O vendedor não precisa agir para o pedido subir.
- O Android pode adiar a tarefa para poupar bateria. O envio não é instantâneo.
- Se o vendedor forçar a parada do app, o envio só volta quando ele abrir o app.
- O controle de pendentes e o reagendamento são código nosso e precisam de teste no modelo de aparelho da empresa.

## Origem

Decisão D-02 da arquitetura.

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

**RF-07.** O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

Diego, reunião 2026-01-13-1400 `05:38`

**RNF-01.** O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

Diego, reunião 2026-01-13-1400 `01:10`

_Gerado pelo Lintel de adrs.yaml._
