# 0008. Usar contas próprias com os papéis fiscal e almoxarifado

Estado: aceita  
Data: 2026-12-22

## Contexto

Só o fiscal pode manifestar desconhecimento ou operação não realizada (RN-03). A confirmação depende da entrada física dada pelo almoxarifado (RN-02). O fiscal também mantém a tabela de CFOP (RF-11). Suposições: a entrada física é registrada na tela deste sistema, e a empresa não tem um login único já em uso.

## Decisão

Cada pessoa tem conta no sistema, com sessão no servidor e senha guardada em Argon2id, um algoritmo próprio para proteger senhas. Há dois papéis. O almoxarifado registra a entrada física. O fiscal cuida da fila, da tabela de CFOP e das manifestações manuais, e aciona o lançamento da nota. A aplicação web confere o papel em cada ação. Toda ação grava quem fez e quando.

## Alternativas consideradas

- Login único da empresa, por OIDC: Depende de um provedor que ninguém citou. Se ele existir, passa a ser a melhor opção, porque evita mais uma senha.

## Consequências

- Cada entrada física e cada manifestação manual têm um autor identificado.
- Alguém precisa criar as contas e desativar as de quem sai da empresa.
- Os usuários passam a ter mais uma senha.
- Se a entrada física já for feita no ERP, o adaptador do ERP passa a lê-la de lá.

## Origem

Decisão D-08 da arquitetura.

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
