# 0004. Enviar manifestações e lançamentos por uma fila no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

A SEFAZ pode estar fora do ar quando o almoxarifado dá entrada, e a manifestação não pode se perder (RF-05, RF-07, RF-08). A ciência tem prazo de 10 dias desde a autorização da nota, e a confirmação, de 90 dias. A confirmação só vale depois da entrada física (RN-02). Desconhecimento e operação não realizada são sempre feitos por alguém do fiscal (RN-03). Suposições: a confirmação sai sozinha depois da entrada física (PA-04), e o fiscal manifesta dentro deste sistema (PA-11). As respostas mudam quem cria a tarefa, mas a fila continua a mesma.

## Decisão

Ciência, confirmação, desconhecimento, operação não realizada e lançamento no ERP viram linhas numa tabela de tarefas. Cada tarefa é gravada na mesma transação do fato que a gerou: o resumo recebido gera a ciência, a entrada física gera a confirmação, e a ação do fiscal gera as demais. O processo de segundo plano pega cada tarefa com SKIP LOCKED, cláusula que pula as linhas já reservadas por outra execução. Ele envia e tenta de novo se falhar. O próprio banco recusa confirmação sem entrada física, e recusa desconhecimento ou operação não realizada sem um usuário do fiscal.

## Alternativas consideradas

- Enviar à SEFAZ dentro da requisição da tela: Se a SEFAZ cair, a entrada física falha na tela ou a confirmação se perde.
- RabbitMQ: Seria mais um serviço para operar, também pode entregar a mesma mensagem duas vezes e não dispensa gravar a tarefa no banco.

## Consequências

- Uma SEFAZ ou um ERP fora do ar atrasa o envio, mas não perde a tarefa.
- Uma tarefa pode ser enviada duas vezes se o processo cair logo após o envio. A resposta de evento já registrado deve contar como sucesso.
- Antes de repetir um lançamento, o sistema deve conferir no ERP se a nota já existe.
- O usuário vê a manifestação como pendente até a SEFAZ responder.
- Tarefa falhando precisa aparecer como aviso na tela, por causa dos prazos de 10 e 90 dias.

## Origem

Decisão D-04 da arquitetura.

**RF-05.** Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação automaticamente.

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

Luciana, reunião 2026-01-14-0930 `01:46`

**RF-07.** Quando o almoxarifado registrar a entrada física de uma nota, o sistema deve enviar a confirmação da operação à SEFAZ.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-08.** Quando um usuário do fiscal manifestar desconhecimento ou operação não realizada, o sistema deve enviar essa manifestação à SEFAZ.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-02.** A confirmação da operação só pode ser feita depois que o almoxarifado der a entrada física.

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

Luciana, reunião 2026-01-14-0930 `01:59`

**RN-03.** Desconhecimento e operação não realizada são sempre manifestados por alguém do fiscal, nunca pelo sistema sozinho.

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

Luciana, reunião 2026-01-14-0930 `02:10`

_Gerado pelo Lintel de adrs.yaml._
