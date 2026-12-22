# 0004. Controlar o estoque por lote e somar o saldo a partir dos movimentos

Estado: proposta  
Data: 2026-12-22

## Contexto

O peso é lançado por categoria, mas a validade é de cada alimento. O lote liga os dois. Sai primeiro o que vence primeiro (RN-02), e a retirada dá baixa no estoque (RF-14). Falta o cliente confirmar duas respostas que mudam este desenho. PA-14, se o estoque é controlado por lote. PA-07, se cada parceiro pode ser pesado separado; sem isso, não há como somar os quilos de cada doador (RF-11). A arquitetura também supõe que quem separa informa os quilos de cada validade, que o descarte dá baixa no estoque (PA-20) e que o alimento sem etiqueta fica "sem data" (PA-01). Também está em aberto quando a separação acontece (PA-15). O que não foi separado não tem validade nem aviso.

## Decisão

Um lote é uma quantidade em quilos de uma categoria, vinda de uma coleta, com a mesma validade. Entrada, retirada e descarte são movimentos do lote, e o saldo é a soma deles. A retirada trava as linhas dos lotes, confere o saldo e dá baixa em uma só transação, começando pelo lote que vence primeiro. O lote sem etiqueta fica "sem data", no fim da ordem de saída e em lista própria. O descarte guarda peso e motivo, e o total descartado é a soma dos movimentos de descarte. Se um descarte feito sem sinal passar do saldo, o servidor grava o fato e marca a diferença para a coordenação revisar.

## Alternativas consideradas

- Um saldo por categoria, atualizado a cada operação: Não diz qual alimento vence primeiro nem explica de onde veio uma diferença.
- Controle por produto (arroz, leite): Pede um cadastro de produtos e mais digitação no galpão, e a pesagem é por categoria.

## Consequências

- O sistema indica o lote que sai primeiro e mostra de onde veio cada diferença de saldo.
- Cada parceiro precisa ser pesado separado na chegada ao galpão.
- Quem separa precisa informar os quilos de cada validade, um dado a mais além da data.
- O saldo não é editado direto. Toda mudança entra como movimento do lote.
- Um lote pode ficar com diferença por causa de descarte feito sem sinal, e a coordenação precisa revisar.

## Origem

Decisão D-04 da arquitetura.

**RF-02.** Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria.

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

Wagner, reunião 2026-02-03-1500 `02:54`

**RF-04.** Quando um alimento com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

Wagner, reunião 2026-02-03-1500 `03:27`

**RF-07.** Quando um alimento for descartado, o sistema deve registrar o peso e o motivo do descarte.

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

Heloísa, reunião 2026-02-03-1500 `04:30`

**RF-12.** Quando uma entidade retirar alimentos, o sistema deve registrar a retirada.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-14.** Quando uma retirada for registrada, o sistema deve dar baixa da quantidade retirada no estoque do galpão.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-15.** O sistema deve mostrar o total de quilos descartados.

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

Heloísa, reunião 2026-02-03-1500 `04:30`

**RN-02.** Na separação, sai primeiro o alimento que vence primeiro.

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

Wagner, reunião 2026-02-03-1500 `04:18`

_Gerado pelo Lintel de adrs.yaml._
