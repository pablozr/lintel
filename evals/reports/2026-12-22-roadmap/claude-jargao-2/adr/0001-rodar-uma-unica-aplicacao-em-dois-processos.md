# 0001. Rodar uma única aplicação em dois processos

Estado: aceita  
Data: 2026-12-22

## Contexto

São cerca de 1.800 notas por mês, e dois setores usam as telas: fiscal e almoxarifado. A consulta à SEFAZ de hora em hora precisa rodar sem ninguém com a tela aberta (RF-04). Uma SEFAZ lenta não pode travar o fiscal. O projeto cobre só a entrada de notas (RN-07).

## Decisão

Uma única base de código roda como dois processos. A aplicação web atende as telas, confere o papel do usuário e grava as ações. O processo de segundo plano consulta a SEFAZ, envia as manifestações, valida NCM e CFOP, vincula CT-e a NF-e, grava os XMLs, fala com o ERP e verifica os 30 dias uma vez por dia. A aplicação web não chama a SEFAZ nem o ERP: ela grava no PostgreSQL, e o processo de segundo plano executa.

## Alternativas consideradas

- Microsserviços, com um serviço para captura, um para validação e um para manifestação: Cada serviço exige publicação e monitoramento próprios, e nenhum requisito pede escala ou times separados.
- Um processo só, com as consultas rodando dentro da aplicação web: Reiniciar ou sobrecarregar as telas interromperia as consultas e os envios à SEFAZ.

## Consequências

- As consultas e os envios continuam quando a aplicação web reinicia.
- Os dois processos são publicados juntos, mesmo quando só um deles muda.
- O processo de segundo plano pode parar sem ninguém notar. A tela deve mostrar a hora da última consulta de cada CNPJ e avisar quando houver atraso ou tarefa falhando.
- O sistema não tem função de emitir nota de saída nem de gerar SPED.

## Origem

Decisão D-01 da arquitetura.

**RF-04.** O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

Luciana, reunião 2026-01-14-0930 `01:34`

**RF-05.** Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-09.** Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta.

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

Luciana, reunião 2026-01-14-0930 `02:24`

**RN-07.** O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora.

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

Luciana, reunião 2026-01-14-0930 `05:28`

_Gerado pelo Lintel de adrs.yaml._
