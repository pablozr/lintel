# 0008. Usar contas próprias com os papéis fiscal e almoxarifado

Estado: aceita  
Data: 2026-12-22

## Contexto

Desconhecimento e operação não realizada precisam ser de alguém do fiscal (RN-03). A confirmação depende da entrada física dada pelo almoxarifado (RN-02). A empresa não informou ter login corporativo. A arquitetura supõe que o almoxarifado registra a entrada física neste sistema e que o fiscal manifesta por ele. O segundo ponto ainda está aberto na PA-11.

## Decisão

Cada pessoa entra com a própria conta, no papel fiscal ou almoxarifado. Só o fiscal altera a tabela de CFOP e manifesta desconhecimento ou operação não realizada. Só o almoxarifado registra entrada física. Cada ação guarda quem fez e quando.

## Alternativas consideradas

- Login único da empresa por OpenID Connect: Depende de um provedor de identidade que ninguém citou. Se ele existir, passa a ser a melhor opção.

## Consequências

- Fica registrado quem manifestou e quem deu entrada.
- É mais uma senha para as pessoas.
- Alguém da empresa precisa desativar a conta de quem sai.
- Contas compartilhadas não podem ser usadas, porque apagam o registro de quem agiu.
- Se a entrada física for registrada no ERP, o adaptador do ERP passa a ler esse registro.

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
