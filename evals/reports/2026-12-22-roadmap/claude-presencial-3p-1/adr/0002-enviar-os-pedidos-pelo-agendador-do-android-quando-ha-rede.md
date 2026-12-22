# 0002. Enviar os pedidos pelo agendador do Android quando há rede

Estado: aceita  
Data: 2026-12-22

## Contexto

Os pedidos gravados sem internet precisam subir quando a conexão volta, sem o vendedor apertar botão (RF-02). Isso vale também com o app fechado. A regra C-01 impede bibliotecas que guardam as tarefas em um banco que não seja o PostgreSQL.

## Decisão

O app agenda o envio no JobScheduler, o agendador do próprio Android, com a condição de haver rede e a opção de sobreviver a reinício. Com o app aberto, ele também tenta enviar assim que a rede volta. O arquivo do pedido só sai da fila do aparelho depois que a API confirma o recebimento.

## Alternativas consideradas

- WorkManager, a biblioteca do Google para tarefas persistentes: Guarda as tarefas em um SQLite interno, e a regra C-01 proíbe SQLite.
- Enviar só com o app aberto: Voltaria a depender de o vendedor lembrar, o que o RF-02 exclui.

## Consequências

- O envio não depende da memória do vendedor.
- O Android pode adiar o envio para poupar bateria, então o pedido pode não subir no instante em que o sinal volta.
- Se o vendedor usar a opção "forçar parada", o envio só retoma quando ele abrir o app de novo.
- O mesmo pedido pode ser enviado mais de uma vez, e a API precisa tratar a repetição (ADR 0003).

## Origem

Decisão D-02 da arquitetura.

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

**RNF-01.** O app deve funcionar no modelo de aparelho Android que a empresa fornece aos vendedores.

> Diego: "A empresa dá um Android pra cada um. Tudo igual, mesmo modelo."

Diego, reunião 2026-01-13-1400 `01:10`

_Gerado pelo Lintel de adrs.yaml._
