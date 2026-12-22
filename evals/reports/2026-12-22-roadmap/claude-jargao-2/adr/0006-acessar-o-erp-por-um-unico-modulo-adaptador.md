# 0006. Acessar o ERP por um único módulo adaptador

Estado: proposta  
Data: 2026-12-22

## Contexto

O cadastro de produtos, o estoque e o pagamento estão no ERP. Nota com NCM diferente do cadastro vai para a fila do fiscal e não pode ser lançada (RF-10, RN-04). Nota cancelada depois do lançamento nunca é estornada sozinha (RN-06). Esta ADR é uma proposta porque depende da PA-09: a nota sem pendência é lançada automaticamente ou por alguém, e antes ou depois da entrada física? A arquitetura supõe que alguém do fiscal lança. Também falta o cliente confirmar que o ERP tem API para ler produtos e lançar notas.

## Decisão

Um único módulo do processo de segundo plano conversa com a API do ERP. Ele lê o NCM do cadastro de produtos e lança a nota liberada. O fiscal aciona o lançamento na tela, e o pedido vira uma tarefa na fila. O NCM é conferido de novo antes do envio. Se estiver diferente, a nota não é lançada. O cancelamento só gera aviso na tela: o adaptador não tem função de estorno.

## Alternativas consideradas

- Ler e gravar direto no banco do ERP: Prende o sistema às tabelas internas do ERP, e a gravação pode pular as validações dele.
- Troca de arquivos em intervalos: O cadastro chegaria com atraso, e o lançamento não teria resposta na hora. É o plano B, dentro do mesmo adaptador, se o ERP não tiver API.

## Consequências

- Trocar a forma de acesso ao ERP não mexe nas regras fiscais.
- Nenhum outro módulo pode chamar o ERP.
- Com o ERP fora do ar, a conferência de NCM e o lançamento esperam na fila.
- O bloqueio por NCM só vale para nota lançada por este sistema. Quem lançar direto no ERP passa por fora dele.

## Origem

Decisão D-06 da arquitetura.

**RF-10.** Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve colocar a nota na fila do fiscal.

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

Luciana, reunião 2026-01-14-0930 `02:42`

**RF-15.** Se o fornecedor cancelar uma nota já lançada, então o sistema deve avisar o fiscal.

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

Luciana, reunião 2026-01-14-0930 `04:14`

**RN-04.** Nota com NCM diferente do NCM do cadastro do produto não pode ser lançada.

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

Luciana, reunião 2026-01-14-0930 `02:42`

**RN-06.** Nota cancelada depois do lançamento nunca é estornada automaticamente; o fiscal decide o que fazer.

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

Luciana, reunião 2026-01-14-0930 `04:14`

_Gerado pelo Lintel de adrs.yaml._
