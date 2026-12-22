# Requisitos de Entrada de notas de fornecedor da Metalúrgica Fortaleza

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve buscar na SEFAZ, pela Distribuição DF-e, os documentos destinados ao CNPJ da matriz e ao CNPJ da filial de Joinville.

**Critérios de aceite**

- Dado um documento disponível na SEFAZ para a matriz e outro para a filial de Joinville, quando as consultas dos dois CNPJs terminam, então os dois documentos aparecem no sistema.

**Origem:** Luciana, reunião 2026-01-14-0930 `00:51`

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

### RF-02

O sistema deve consultar a Distribuição DF-e de hora em hora para cada CNPJ.

**Critérios de aceite**

- Dado um CNPJ sem documento novo, quando a consulta termina, então a próxima consulta desse CNPJ ocorre 1 hora depois.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:34`

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

### RF-03

Quando uma consulta à Distribuição DF-e terminar, o sistema deve guardar o último NSU recebido para o CNPJ consultado.

**Critérios de aceite**

- Dado que a consulta da matriz terminou no NSU 150, quando a próxima consulta da matriz começa, então ela pede os documentos a partir do NSU 150.
- Dado que a matriz está no NSU 150 e a filial no NSU 80, quando a matriz avança para o NSU 160, então o NSU guardado da filial continua 80.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:58`

> Thiago: "Isso, os dois. Cada um com o seu NSU."

### RF-04

Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação na SEFAZ automaticamente.

**Critérios de aceite**

- Dado o resumo de uma nota recém-recebido, quando o sistema o processa, então a ciência da operação é registrada na SEFAZ sem ação de usuário.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-05

Quando a SEFAZ liberar o XML completo de uma nota com ciência da operação, o sistema deve baixar esse XML.

**Critérios de aceite**

- Dada uma nota com ciência registrada e XML completo liberado, quando o sistema consulta a SEFAZ, então o XML completo fica guardado e ligado à nota, sem ação de usuário.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-06

Quando o almoxarifado der entrada física do material de uma nota, o sistema deve enviar à SEFAZ a confirmação da operação.

**Critérios de aceite**

- Dada uma nota com ciência, quando o almoxarifado registra a entrada física, então a confirmação da operação é enviada à SEFAZ.

**Origem:** inferido, ver as perguntas em aberto.

### RF-07

O sistema deve permitir que um usuário do fiscal manifeste desconhecimento da operação ou operação não realizada para uma nota.

**Critérios de aceite**

- Dada uma nota com ciência, quando um usuário do fiscal escolhe "desconhecimento da operação", então essa manifestação é registrada na SEFAZ.
- Dada uma nota com ciência, quando um usuário do fiscal escolhe "operação não realizada", então essa manifestação é registrada na SEFAZ.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:10`

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

### RF-08

Se uma nota ficar com ciência e sem confirmação da operação por mais de 30 dias, então o sistema deve gerar um alerta.

**Critérios de aceite**

- Dada uma nota com ciência há 31 dias e sem confirmação, quando o sistema verifica os prazos, então existe um alerta para essa nota.
- Dada uma nota com ciência há 30 dias e sem confirmação, quando o sistema verifica os prazos, então não existe alerta para essa nota.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:24`

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

### RF-09

Se o NCM de um item da nota for diferente do NCM do cadastro do produto, então o sistema deve bloquear o lançamento da nota.

**Critérios de aceite**

- Dada uma nota com um item de NCM 7318.15.00 e o produto cadastrado com NCM 7318.16.00, quando alguém tenta lançar a nota, então o lançamento é recusado.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RF-10

Quando uma nota for bloqueada por NCM diferente, o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dada uma nota bloqueada por NCM, quando o fiscal abre a fila, então a nota aparece nela.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RF-11

Quando o CFOP de saída da nota estiver na tabela de-para, o sistema deve preencher o CFOP de entrada com o valor correspondente da tabela.

**Critérios de aceite**

- Dada a tabela com 5102 para 1102, quando chega uma nota com CFOP 5102, então o CFOP de entrada é 1102.
- Dada a tabela com 6102 para 2102, quando chega uma nota com CFOP 6102, então o CFOP de entrada é 2102.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-12

O sistema deve permitir que o fiscal mantenha a tabela de-para de CFOP.

**Critérios de aceite**

- Dado um usuário do fiscal, quando ele inclui, altera ou exclui uma linha da tabela, então a próxima nota processada usa a tabela atualizada.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-13

Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dado um CFOP de saída fora da tabela, quando a nota é processada, então ela aparece na fila do fiscal com o CFOP de entrada vazio.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:18`

> Thiago: "E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta."

### RF-14

O sistema deve receber os CT-es pela Distribuição DF-e.

**Critérios de aceite**

- Dado um CT-e disponível na distribuição para um dos dois CNPJs, quando a consulta termina, então o CT-e aparece no sistema.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-15

Quando receber um CT-e, o sistema deve vincular o CT-e a cada NF-e cuja chave de acesso esteja dentro dele.

**Critérios de aceite**

- Dado um CT-e com a chave de uma NF-e já recebida, quando o CT-e é processado, então ele aparece vinculado a essa NF-e.
- Dado um CT-e com as chaves de três NF-es já recebidas, quando o CT-e é processado, então ele aparece vinculado às três.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-16

Se o fornecedor cancelar uma nota já lançada, então o sistema deve avisar o fiscal.

**Critérios de aceite**

- Dada uma nota lançada, quando o sistema recebe o cancelamento dela, então o fiscal recebe um aviso que identifica a nota cancelada.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RF-17

Quando uma nota passar nas conferências de NCM e CFOP, o sistema deve liberar a nota para lançamento no ERP.

**Critérios de aceite**

- Dada uma nota com todos os NCMs iguais aos do cadastro e CFOP na tabela de-para, quando as conferências terminam, então a nota fica liberada para lançamento e fora da fila do fiscal.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve guardar o XML das notas por 5 anos.

**Critérios de aceite**

- Dado um XML com menos de 5 anos de guarda, quando alguém ou uma rotina de limpeza tenta apagá-lo, então o XML continua guardado e pode ser aberto.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:29`

> Luciana: "Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter."

### RNF-02

O sistema deve guardar os XMLs no storage do ERP.

**Critérios de aceite**

- Depois de baixado, o XML completo de uma nota é encontrado no storage do ERP.

**Origem:** Thiago, reunião 2026-01-14-0930 `04:36`

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

## Regras de negócio

### RN-01

Quando uma consulta à SEFAZ não traz documento novo, é preciso esperar 1 hora para consultar o mesmo CNPJ de novo, para evitar a rejeição 656 e o bloqueio do CNPJ.

**Critérios de aceite**

- Depois de uma consulta sem documento novo às 10h00, nenhuma consulta do mesmo CNPJ é enviada antes das 11h00.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:16`

> Luciana: "Dá a rejeição seis cinco seis, consumo indevido. Se você consulta e não tem documento novo, tem que esperar uma hora. Se ficar martelando, eles bloqueiam o CNPJ por um tempo. Aconteceu com o sistema antigo."

### RN-02

A confirmação da operação só pode ser feita depois que o almoxarifado der entrada física do material.

**Critérios de aceite**

- Dada uma nota sem entrada física, quando alguém tenta confirmar a operação, então o sistema recusa e nada é enviado à SEFAZ.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:59`

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

### RN-03

Desconhecimento da operação e operação não realizada são sempre manifestados por uma pessoa do fiscal, nunca automaticamente.

**Critérios de aceite**

- Toda manifestação de desconhecimento ou de operação não realizada tem registrado o usuário do fiscal que a fez.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:10`

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

### RN-04

O sistema nunca escolhe um CFOP de entrada que não esteja na tabela de-para.

**Critérios de aceite**

- Com um CFOP de saída fora da tabela, o sistema não preenche nem sugere CFOP de entrada.

**Origem:** Luciana, reunião 2026-01-14-0930 `03:27`

> Luciana: "Isso, não chuta de jeito nenhum."

### RN-05

Nota cancelada depois do lançamento não é estornada automaticamente; o fiscal analisa e decide.

**Critérios de aceite**

- Dada uma nota lançada, quando chega o cancelamento dela, então o sistema não gera sozinho nenhum estorno do lançamento, do estoque nem do pagamento programado.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RN-06

O projeto cobre só a entrada de notas; a emissão de nota de saída e o SPED ficam fora.

**Critérios de aceite**

- O sistema entregue não tem função de emitir nota de saída nem de gerar SPED.

**Origem:** Luciana, reunião 2026-01-14-0930 `05:28`

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

## Glossário

- **NF-e**: Nota fiscal eletrônica. Neste projeto, a nota que o fornecedor emite para a Metalúrgica Fortaleza.
- **CT-e**: Conhecimento de transporte eletrônico, o documento fiscal do frete. Traz dentro dele a chave de acesso das notas transportadas.
- **XML**: Arquivo com o conteúdo completo de um documento fiscal eletrônico.
- **Chave de acesso**: Número que identifica uma única NF-e. É por ela que o CT-e é vinculado à nota.
- **SEFAZ**: Secretaria da Fazenda, de onde o sistema busca as notas e onde registra as manifestações.
- **Distribuição DF-e**: Serviço da SEFAZ que entrega os documentos fiscais destinados a um CNPJ.
- **NSU**: Número sequencial que a SEFAZ dá a cada documento distribuído a um CNPJ. O último NSU guardado indica de onde a próxima consulta continua.
- **Rejeição 656**: Resposta de "consumo indevido" que a SEFAZ dá a quem consulta de novo antes da hora. Insistir bloqueia o CNPJ por um tempo.
- **Resumo da nota**: Versão curta da nota, que chega antes de a SEFAZ liberar o XML completo.
- **Manifestação**: Registro na SEFAZ da posição de quem recebeu a nota. Pode ser ciência, confirmação, desconhecimento ou operação não realizada.
- **Ciência da operação**: Manifestação de que a empresa sabe que a nota existe. Libera o XML completo.
- **Confirmação da operação**: Manifestação de que a operação aconteceu. Só é feita depois da entrada física.
- **Desconhecimento da operação**: Manifestação de que a empresa não reconhece a operação da nota.
- **Operação não realizada**: Manifestação de que a operação da nota era conhecida, mas não se concretizou.
- **Entrada física**: Registro do almoxarifado de que o material chegou e foi conferido.
- **Lançamento**: Registro da nota de fornecedor no ERP.
- **NCM**: Código que classifica a mercadoria. Vem em cada item da nota e também está no cadastro do produto.
- **CFOP**: Código do tipo de operação fiscal. O fornecedor usa um CFOP de saída e a entrada usa outro, como 5102 e 1102.
- **Tabela de-para de CFOP**: Tabela mantida pelo fiscal que indica o CFOP de entrada de cada CFOP de saída do fornecedor.
- **Fila do fiscal**: Lista das notas que não podem seguir sem análise de alguém do fiscal.

## Perguntas em aberto

- **PA-01.** Quando uma nota vem em vários CT-es, como o frete deve ser rateado? Luciana ficou de ver com o contador. (sobre RF-15)
- **PA-02.** Qual é a tolerância para diferença de valor entre a nota e o pedido de compra, e o que acontece com a nota acima dela? Luciana ficou de ver com o compras. (sobre RF-17)
- **PA-03.** Como o sistema deve tratar a nota de fornecedor do Simples Nacional, já que uns destacam o crédito de ICMS nas informações complementares e outros não? (sobre RF-17)
- **PA-04.** Depois da entrada física, a confirmação da operação vai para a SEFAZ sozinha ou alguém precisa mandar? Se for alguém, quem? (sobre RF-06, RN-02)
- **PA-05.** A nota que passa nas conferências é lançada no ERP automaticamente ou uma pessoa faz o lançamento? (sobre RF-17)
- **PA-06.** Quem recebe o alerta dos 30 dias e o aviso de nota cancelada, e por onde (e-mail, tela do sistema ou outro)? (sobre RF-08, RF-16)
- **PA-08.** Depois de analisar uma nota na fila, o que o fiscal pode fazer? Por exemplo, liberar com o NCM diferente, corrigir o cadastro ou recusar a nota. (sobre RF-10, RF-13)
- **PA-09.** Como o sistema descobre qual produto do cadastro corresponde a cada item da nota do fornecedor, e o que faz quando não encontra? (sobre RF-09)
- **PA-10.** O que o sistema deve fazer quando a nota é cancelada antes de ser lançada? (sobre RF-16)
- **PA-11.** Os 5 anos de guarda contam a partir de que data (emissão, recebimento ou outra) e valem também para o XML do CT-e? (sobre RNF-01)
- **PA-12.** A caixa de e-mail do fiscal que hoje recebe os XMLs continua em uso ou é desativada quando a busca na SEFAZ entrar no ar? (sobre RF-01)
- **PA-13.** O que o sistema deve fazer quando o CT-e chega antes da NF-e que ele cita? (sobre RF-15)
