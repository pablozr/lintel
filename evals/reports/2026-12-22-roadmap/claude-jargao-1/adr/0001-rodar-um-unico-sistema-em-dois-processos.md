# 0001. Rodar um único sistema em dois processos

Estado: aceita  
Data: 2026-12-22

## Contexto

A consulta à SEFAZ roda de hora em hora, sem ninguém na tela (RF-04), e a ciência da operação sai sem ação de usuário (RF-05). A tela não pode travar enquanto a SEFAZ responde. O volume citado na reunião é de cerca de 1.800 notas por mês. O projeto cobre só a entrada de notas (RN-07).

## Decisão

Um único código roda como dois processos: a aplicação web e o processo de segundo plano. Os dois usam o mesmo PostgreSQL e conversam só por ele. Quando a tela precisa de algo da SEFAZ ou do ERP, a aplicação web grava uma tarefa no banco, e o processo de segundo plano executa. A aplicação web não chama a SEFAZ nem o ERP. Ela lê do storage o XML que o usuário baixa.

## Alternativas consideradas

- Microsserviços separados para NF-e, CT-e e validação: Trariam mais deploys e chamadas de rede sem que um requisito peça isso.
- Um processo só, com as consultas dentro da aplicação web: Reiniciar ou travar a tela pararia também as consultas à SEFAZ.

## Consequências

- Reiniciar a aplicação web não interrompe as consultas à SEFAZ.
- Os dois processos são atualizados juntos, porque dividem o código e as tabelas.
- A equipe precisa manter os módulos separados dentro do código. Nada na estrutura obriga isso.
- O processo de segundo plano precisa de reinício automático. A tela precisa avisar quando um CNPJ passar de duas horas sem consulta concluída.
- O sistema não terá função de emitir nota de saída nem de gerar SPED.

## Origem

Decisão D-01 da arquitetura.

**RF-04.** O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

Luciana, reunião 2026-01-14-0930 `01:34`

**RF-05.** Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RN-07.** O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora.

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

Luciana, reunião 2026-01-14-0930 `05:28`

_Gerado pelo Lintel de adrs.yaml._
