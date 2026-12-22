# 0004. Enviar manifestações e lançamentos por uma fila no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

A SEFAZ ou o ERP pode estar fora do ar quando a pessoa clica, e o pedido não pode se perder. A ciência é automática. A confirmação só pode sair depois da entrada física (RN-02). Desconhecimento e operação não realizada são sempre de alguém do fiscal (RN-03). A arquitetura supõe que a confirmação sai sozinha após a entrada física, como diz a RF-07. A PA-04 ainda está aberta. A resposta pode mudar quem dispara a confirmação, mas não a escolha da fila.

## Decisão

Toda manifestação e todo lançamento vira uma linha numa tabela de fila, com chave única. A linha é gravada na mesma transação do fato que a causou: o resumo recebido gera a ciência, a entrada física gera a confirmação, a escolha do fiscal gera o desconhecimento ou a operação não realizada, e o pedido de lançamento gera o envio ao ERP. As rotinas leem a fila, enviam e tentam de novo se falhar. O próprio banco recusa confirmação sem entrada física e recusa desconhecimento ou operação não realizada sem um usuário do fiscal.

## Alternativas consideradas

- Enviar durante o clique do usuário: A tela ficaria presa à SEFAZ, e uma queda entre o registro e o envio perderia a manifestação.
- Fila dedicada com RabbitMQ: É mais um serviço para operar, e ele também pode entregar a mesma mensagem duas vezes.

## Consequências

- Uma queda da SEFAZ ou do ERP não perde o pedido.
- O usuário vê "envio pendente" até a SEFAZ responder.
- Uma queda no meio pode repetir o envio. A resposta de evento já registrado deve ser tratada como sucesso, e isso precisa ser testado em homologação.
- As regras RN-02 e RN-03 precisam valer no banco, não só na tela.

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
