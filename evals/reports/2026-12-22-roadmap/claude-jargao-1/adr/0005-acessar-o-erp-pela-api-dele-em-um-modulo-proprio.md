# 0005. Acessar o ERP pela API dele em um módulo próprio

Estado: proposta  
Data: 2026-12-22

## Contexto

Nota com NCM diferente do cadastro do produto não pode ser lançada e vai para a fila do fiscal (RF-10, RN-04). O CFOP de entrada sai da tabela de-para mantida pelo fiscal (RF-11, RN-05), e CFOP fora da tabela também leva a nota para a fila (RF-12). O cadastro de produtos, o estoque e o pagamento ficam no ERP. Continua proposta porque depende de respostas do cliente. A principal é se o ERP tem API para ler produto e dar entrada de nota: sem ela, a decisão volta para debate. Também faltam a PA-07 (como achar o produto do cadastro a partir do item da nota) e a PA-09 (quem manda lançar e em que momento). A arquitetura supõe que o fiscal manda lançar. A PA-06 (o que o fiscal pode fazer com a nota na fila) e a PA-08 (se um CFOP de saída pode virar mais de um CFOP de entrada) mudam as regras da fila e da tabela.

## Decisão

Um módulo do processo de segundo plano é o único ponto que fala com o ERP. Ele lê o NCM do cadastro e envia o lançamento pela API do ERP. O NCM e o CFOP são conferidos quando o XML completo chega e de novo antes do lançamento. Vai para a fila do fiscal a nota com NCM diferente, com CFOP de saída ausente da tabela de-para ou com item sem ligação com um produto do cadastro. O CFOP de entrada ausente da tabela fica vazio. A tabela de-para fica no PostgreSQL do sistema. O fiscal manda lançar pela tela. Sem resposta do ERP, a nota fica pendente e não é lançada.

## Alternativas consideradas

- Ler e gravar direto nas tabelas do banco do ERP: Pularia as validações do ERP e poderia quebrar a cada atualização dele.
- Fazer a entrada de notas como customização dentro do ERP: Não se sabe qual é o ERP nem o que ele permite, e a consulta à SEFAZ ficaria presa às versões dele.

## Consequências

- O ERP continua aplicando as próprias regras de estoque e pagamento.
- O lançamento não é imediato. A tela mostra "enviando" até o ERP responder.
- Um lançamento repetido precisa ser reconhecido no ERP pela chave da nota. Isso falta testar no ambiente de teste do ERP.
- O bloqueio por NCM precisa valer no envio ao ERP, e não só na tela.
- Se a API do ERP não existir ou mudar, só este módulo é reescrito.

## Origem

Decisão D-05 da arquitetura.

**RF-10.** Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve colocar a nota na fila do fiscal.

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

Luciana, reunião 2026-01-14-0930 `02:42`

**RF-11.** O sistema deve permitir que o fiscal mantenha a tabela de-para de CFOP.

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

Luciana, reunião 2026-01-14-0930 `02:59`

**RF-12.** Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal.

> Thiago: "E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta."

Thiago, reunião 2026-01-14-0930 `03:18`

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
