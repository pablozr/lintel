# 0007. Usar login próprio com os papéis fiscal e almoxarifado

Estado: proposta  
Data: 2026-12-22

## Contexto

A confirmação da operação só pode sair depois da entrada física dada pelo almoxarifado (RN-02). Desconhecimento e operação não realizada são sempre manifestados por alguém do fiscal (RN-03), então o sistema precisa saber quem agiu. Continua proposta porque depende de respostas do cliente. A PA-04 pergunta se a confirmação sai automaticamente depois da entrada física: a arquitetura supõe que sim. A PA-11 pergunta se a manifestação manual é feita neste sistema: a arquitetura supõe que sim. Falta saber também se a entrada física é registrada aqui ou no ERP, e se a empresa tem um provedor de login. Se tiver, usá-lo é a troca recomendada.

## Decisão

Cada pessoa entra com usuário e senha do sistema. A senha é guardada com Argon2id. O papel almoxarifado registra a entrada física, e na mesma transação nasce a tarefa de confirmação da operação. O papel fiscal mantém a tabela de-para, trata a fila, manda lançar e manifesta desconhecimento ou operação não realizada. O servidor recusa a confirmação de nota sem entrada física e recusa os dois eventos manuais sem um usuário do fiscal. Cada ação grava quem fez e quando.

## Alternativas consideradas

- Login único da empresa por OpenID Connect: Ninguém disse que a empresa tem um provedor de login. Se tiver, é a troca recomendada.
- Um usuário compartilhado por setor: Não mostraria quem desconheceu uma nota.

## Consequências

- Toda manifestação manual tem uma pessoa do fiscal identificada.
- As recusas são feitas no servidor. Esconder o botão na tela não basta.
- Nenhuma rotina automática pode criar tarefa de desconhecimento ou de operação não realizada.
- Alguém precisa criar usuários e desligar quem sai da empresa. Falta o cliente dizer quem.
- Se o almoxarifado já dá entrada no ERP, haverá registro em dobro até que o ERP envie esse dado.

## Origem

Decisão D-07 da arquitetura.

**RF-07.** Quando o almoxarifado registrar a entrada física de uma nota, o sistema deve enviar a confirmação da operação à SEFAZ.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-08.** Quando um usuário do fiscal manifestar desconhecimento ou operação não realizada, o sistema deve enviar essa manifestação à SEFAZ.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RF-11.** O sistema deve permitir que o fiscal mantenha a tabela de-para de CFOP.

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

Luciana, reunião 2026-01-14-0930 `02:59`

**RN-02.** A confirmação da operação só pode ser feita depois que o almoxarifado der a entrada física.

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

Luciana, reunião 2026-01-14-0930 `01:59`

**RN-03.** Desconhecimento e operação não realizada são sempre manifestados por alguém do fiscal, nunca pelo sistema sozinho.

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

Luciana, reunião 2026-01-14-0930 `02:10`

_Gerado pelo Lintel de adrs.yaml._
