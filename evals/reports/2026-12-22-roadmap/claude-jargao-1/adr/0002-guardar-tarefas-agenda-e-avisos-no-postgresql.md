# 0002. Guardar tarefas, agenda e avisos no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

Depois de uma consulta sem documento novo, o CNPJ só pode ser consultado de novo após uma hora, ou a SEFAZ responde com a rejeição 656 (RN-01). Uma entrada física registrada precisa gerar a confirmação da operação (RF-07), e essa tarefa não pode se perder. O PostgreSQL é o único banco permitido (C-01). A PA-05 está aberta: não se sabe quem recebe os avisos nem se chegam por tela ou e-mail. A arquitetura supõe a tela. A resposta muda a entrega do aviso, não o lugar onde as tarefas ficam.

## Decisão

Uma tabela guarda as tarefas pendentes e o horário da próxima consulta de cada CNPJ em cada serviço (NF-e e CT-e). A tarefa é gravada na mesma transação do dado que a gerou. O processo de segundo plano reserva cada tarefa com SKIP LOCKED, executa e tenta de novo se falhar. Cada consulta busca os lotes seguintes até acabar e marca a próxima para 60 minutos depois do seu fim. Há uma consulta por vez para cada CNPJ e serviço. Depois de uma rejeição 656, a espera também é de uma hora. Uma verificação diária cria um aviso para cada nota com ciência há mais de 30 dias e sem confirmação. O cancelamento de uma nota já lançada cria um aviso que identifica a nota e não estorna nada. Os avisos ficam em tabela e aparecem na tela.

## Alternativas consideradas

- RabbitMQ: Seria mais um servidor para manter, e gravar no banco e publicar na fila ainda exigiria uma tabela intermediária.
- Cron do sistema operacional em horários fixos: Uma consulta que terminasse às 10h02 seria repetida às 11h00, antes de uma hora, com risco de rejeição 656.

## Consequências

- O intervalo de uma hora vale mesmo depois de um reinício, porque o horário está no banco.
- O horário da consulta anda a cada rodada. Um dia pode fechar com 23 consultas por CNPJ em cada serviço, uma a menos que o critério do RF-04.
- Nova tentativa e recuperação de tarefa presa são código da equipe.
- Uma tarefa pode rodar duas vezes. Cada evento precisa guardar a chave da nota e o tipo para reconhecer a repetição.
- Nenhum outro programa pode consultar os mesmos CNPJs por NSU, ou a rejeição 656 pode vir por causa dele.
- A espera de uma hora no CT-e e o formato em que o cancelamento chega precisam ser conferidos nas notas técnicas da SEFAZ antes de construir.

## Origem

Decisão D-02 da arquitetura.

**RF-04.** O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

Luciana, reunião 2026-01-14-0930 `01:34`

**RF-05.** Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-07.** Quando o almoxarifado registrar a entrada física de uma nota, o sistema deve enviar a confirmação da operação à SEFAZ.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-09.** Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta.

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

Luciana, reunião 2026-01-14-0930 `02:24`

**RF-15.** Se o fornecedor cancelar uma nota já lançada, então o sistema deve avisar o fiscal.

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

Luciana, reunião 2026-01-14-0930 `04:14`

**RN-01.** Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após uma hora, para evitar a rejeição 656 (consumo indevido).

> Luciana: "Dá a rejeição seis cinco seis, consumo indevido. Se você consulta e não tem documento novo, tem que esperar uma hora. Se ficar martelando, eles bloqueiam o CNPJ por um tempo. Aconteceu com o sistema antigo."

Luciana, reunião 2026-01-14-0930 `01:16`

**RN-06.** Nota cancelada depois do lançamento nunca é estornada automaticamente; o fiscal decide o que fazer.

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

Luciana, reunião 2026-01-14-0930 `04:14`

_Gerado pelo Lintel de adrs.yaml._
