# 0006. Isolar a conversa com o ERP em um adaptador próprio

Estado: proposta  
Data: 2026-12-22

## Contexto

O sistema precisa do NCM do cadastro de produtos e precisa enviar o lançamento ao ERP. Nota com NCM divergente não pode ser lançada (RN-04), e nota cancelada depois do lançamento nunca é estornada sozinha (RN-06). O ERP e seus meios de integração não foram informados. Esta ADR fica como proposta até o cliente responder a três pontos. Primeiro, qual é o ERP e qual é a sua interface oficial de integração. Segundo, a PA-09: quem lança a nota e em que momento. A arquitetura supõe que alguém do fiscal pede o lançamento na tela. Terceiro, a PA-07: como achar o produto do cadastro que corresponde ao item da nota. Sem essa ligação, a comparação de NCM não funciona.

## Decisão

Um módulo do sistema concentra toda a conversa com o ERP. O resto do código só fala com esse módulo. Ele faz duas coisas: lê o NCM do cadastro de produtos e envia o lançamento já validado, pela interface oficial do ERP. Nota com divergência de NCM vai para a fila do fiscal e não entra na fila de lançamento. Nota lançada e depois cancelada só gera aviso ao fiscal. Nada é enviado ao ERP por causa do cancelamento.

## Alternativas consideradas

- Ler e gravar direto nas tabelas do ERP: Pula as validações do ERP e pode quebrar quando ele for atualizado.
- Copiar o cadastro de produtos por planilha: O NCM ficaria desatualizado entre as cargas, e a comparação daria resultado errado.

## Consequências

- O que ainda não se sabe do ERP fica em um lugar só.
- O módulo só pode ser fechado depois de conhecer a interface do ERP.
- Se alguém lançar a nota direto no ERP, o bloqueio por NCM não atua. Impedir isso exige configurar o ERP.
- Nenhuma outra parte do código pode acessar o ERP nem as tabelas dele.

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

**RN-05.** O CFOP de entrada sai da tabela de-para, a partir do CFOP de saída do fornecedor.

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

Luciana, reunião 2026-01-14-0930 `02:59`

**RN-06.** Nota cancelada depois do lançamento nunca é estornada automaticamente; o fiscal decide o que fazer.

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

Luciana, reunião 2026-01-14-0930 `04:14`

_Gerado pelo Lintel de adrs.yaml._
