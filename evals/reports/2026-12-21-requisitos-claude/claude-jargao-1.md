# Requisitos de Entrada de notas de fornecedor da Metalúrgica Fortaleza

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve buscar na SEFAZ, pela Distribuição DF-e, as notas emitidas contra o CNPJ da matriz e o CNPJ da filial de Joinville.

**Critérios de aceite**

- Dada uma nota emitida contra a matriz e outra contra a filial, quando os dois CNPJs são consultados, então as duas notas aparecem no sistema.

**Origem:** Luciana, reunião 2026-01-14-0930 `00:51`

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

### RF-02

Quando uma consulta à SEFAZ terminar, o sistema deve guardar o último NSU recebido daquele CNPJ.

**Critérios de aceite**

- Dado que a consulta da matriz terminou no NSU 150 e a da filial no NSU 80, quando as duas consultas terminam, então o sistema tem guardado 150 para a matriz e 80 para a filial.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:58`

> Thiago: "Isso, os dois. Cada um com o seu NSU."

### RF-03

Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação na SEFAZ sem ação de uma pessoa.

**Critérios de aceite**

- Dado um resumo de nota recebido, quando o sistema processa o resumo, então a ciência da operação é registrada na SEFAZ sem que ninguém clique em nada.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-04

Quando a SEFAZ liberar o XML completo da nota, o sistema deve baixar esse XML.

**Critérios de aceite**

- Dada uma nota com ciência registrada, quando a SEFAZ entrega o XML completo em uma consulta, então o XML fica guardado e ligado à nota.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-05

Quando alguém do fiscal escolher desconhecimento ou operação não realizada para uma nota, o sistema deve enviar essa manifestação à SEFAZ.

**Critérios de aceite**

- Dada uma nota com ciência, quando uma pessoa do fiscal escolhe "desconhecimento", então a manifestação de desconhecimento dessa nota é enviada à SEFAZ.

**Origem:** inferido, ver as perguntas em aberto.

### RF-06

Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta.

**Critérios de aceite**

- Dada uma nota com ciência há 31 dias e sem confirmação, quando o sistema verifica os prazos, então existe um alerta para essa nota.
- Dada uma nota com ciência há 30 dias e sem confirmação, quando o sistema verifica os prazos, então não existe alerta para essa nota.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:24`

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

### RF-07

Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dado um produto com NCM 7318.15.00 no cadastro, quando chega uma nota desse produto com NCM 7318.16.00, então a nota aparece na fila do fiscal.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RF-08

O sistema deve definir o CFOP de entrada pela tabela de-para, a partir do CFOP de saída do fornecedor.

**Critérios de aceite**

- Dada a tabela com 5102 para 1102, quando chega uma nota com CFOP de saída 5102, então o CFOP de entrada é 1102.
- Dada a tabela com 6102 para 2102, quando chega uma nota com CFOP de saída 6102, então o CFOP de entrada é 2102.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-09

O sistema deve permitir que o fiscal altere a tabela de-para de CFOP.

**Critérios de aceite**

- Dada uma pessoa do fiscal, quando ela inclui um CFOP de saída com o CFOP de entrada correspondente, então a próxima nota com esse CFOP de saída usa o novo par.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-10

Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dado um CFOP de saída que não está na tabela, quando a nota chega, então ela aparece na fila do fiscal com o CFOP de entrada vazio.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:18`

> Thiago: "E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta."

### RF-11

O sistema deve receber os CT-es pela Distribuição DF-e.

**Critérios de aceite**

- Dado um CT-e disponível na Distribuição DF-e para um dos dois CNPJs, quando esse CNPJ é consultado, então o CT-e aparece no sistema.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-12

Quando chegar um CT-e, o sistema deve vincular o CT-e a cada NF-e cuja chave de acesso ele traz.

**Critérios de aceite**

- Dado um CT-e com a chave de acesso de uma nota recebida, quando o CT-e chega, então ele aparece vinculado a essa nota.
- Dado um CT-e com as chaves de três notas recebidas, quando o CT-e chega, então ele aparece vinculado às três.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-13

Se o fornecedor cancelar uma nota que já foi lançada, então o sistema deve avisar o fiscal.

**Critérios de aceite**

- Dada uma nota lançada, quando o sistema recebe da SEFAZ o cancelamento dela, então o fiscal recebe um aviso que identifica a nota.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RF-14

Quando a nota passar na conferência de NCM e de CFOP, o sistema deve liberar a nota para lançamento no ERP.

**Critérios de aceite**

- Dada uma nota com NCM igual ao do cadastro e CFOP de saída na tabela de-para, quando a conferência termina, então a nota fica liberada para lançamento e fora da fila do fiscal.

**Origem:** inferido, ver as perguntas em aberto.

### RF-15

Se a SEFAZ responder com a rejeição 656, então o sistema deve esperar 1 hora antes de consultar de novo aquele CNPJ.

**Critérios de aceite**

- Dada uma rejeição 656 às 10:00 para a matriz, quando chega 10:59, então nenhuma nova consulta da matriz foi feita.

**Origem:** inferido, ver as perguntas em aberto.

### RF-16

Quando uma nova consulta de um CNPJ começar, o sistema deve continuar do último NSU guardado daquele CNPJ.

**Critérios de aceite**

- Dado o NSU 150 guardado para a matriz, quando a próxima consulta da matriz começa, então ela pede à SEFAZ os documentos depois do 150.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:40`

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

## Requisitos não funcionais

### RNF-01

O sistema deve guardar o XML de cada nota por 5 anos.

**Critérios de aceite**

- O XML de uma nota guardada há 4 anos e 11 meses pode ser aberto e é igual ao arquivo baixado da SEFAZ.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:29`

> Luciana: "Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter."

### RNF-02

O sistema deve guardar os XMLs no storage do ERP.

**Critérios de aceite**

- Dado um XML baixado da SEFAZ, quando ele é guardado, então o arquivo está no storage do ERP.

**Origem:** Thiago, reunião 2026-01-14-0930 `04:36`

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

### RNF-03

O sistema deve processar pelo menos 1.800 notas por mês.

**Critérios de aceite**

- Em teste com 1.800 notas distribuídas em um mês simulado, todas terminam liberadas para lançamento ou na fila do fiscal, e nenhuma se perde.

**Origem:** inferido, ver as perguntas em aberto.

## Regras de negócio

### RN-01

Cada CNPJ é consultado na SEFAZ de hora em hora.

**Critérios de aceite**

- Dada a consulta de hora em hora da matriz feita às 10:00, quando chega 11:00, então o sistema faz a consulta seguinte da matriz.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:34`

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

### RN-02

A confirmação da operação só pode ser feita depois que o almoxarifado der entrada física do material.

**Critérios de aceite**

- Dada uma nota sem entrada física, quando alguém tenta confirmar a operação, então o sistema recusa e nada é enviado à SEFAZ.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:59`

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

### RN-03

Desconhecimento e operação não realizada nunca são automáticos; alguém do fiscal analisa e manifesta.

**Critérios de aceite**

- Dada uma nota com ciência há 31 dias e sem ação do fiscal, quando o sistema verifica os prazos, então nenhum desconhecimento nem operação não realizada é enviado à SEFAZ.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:10`

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

### RN-04

Nota com NCM diferente do NCM do cadastro do produto não pode ser lançada.

**Critérios de aceite**

- Dada uma nota na fila do fiscal por NCM diferente, quando alguém tenta lançar a nota, então o sistema recusa o lançamento.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RN-05

O cancelamento de uma nota já lançada não gera estorno automático; o fiscal decide o que fazer.

**Critérios de aceite**

- Dada uma nota lançada, quando o fornecedor cancela a nota, então o lançamento, o estoque e o pagamento programado continuam como estavam até o fiscal agir.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RN-06

O projeto cobre só a entrada de notas; a nota de saída e o SPED ficam fora.

**Critérios de aceite**

- O sistema entregue não tem função para emitir nota de saída nem para gerar SPED.

**Origem:** Luciana, reunião 2026-01-14-0930 `05:28`

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

### RN-07

Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após 1 hora.

**Critérios de aceite**

- Dada uma consulta da matriz às 10:00 sem documento novo, quando chega 10:59, então nenhuma nova consulta da matriz foi feita.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:16`

> Luciana: "Dá a rejeição seis cinco seis, consumo indevido. Se você consulta e não tem documento novo, tem que esperar uma hora. Se ficar martelando, eles bloqueiam o CNPJ por um tempo. Aconteceu com o sistema antigo."

## Glossário

- **NF-e**: Nota fiscal eletrônica. Neste projeto, a nota que o fornecedor emite contra a Metalúrgica Fortaleza.
- **CT-e**: Conhecimento de transporte eletrônico, o documento fiscal do frete. Traz a chave de acesso das notas transportadas.
- **XML**: Arquivo eletrônico com o conteúdo completo da nota ou do CT-e.
- **Chave de acesso**: Número de 44 dígitos que identifica cada NF-e ou CT-e.
- **SEFAZ**: Secretaria da Fazenda, que autoriza as notas e as entrega na consulta.
- **Distribuição DF-e**: Serviço da SEFAZ que entrega os documentos fiscais emitidos contra um CNPJ.
- **NSU**: Número sequencial que a SEFAZ dá a cada documento entregue a um CNPJ. Mostra de onde a próxima consulta continua.
- **Resumo da nota**: Dados básicos da nota que a SEFAZ entrega antes de liberar o XML completo.
- **Manifestação**: Resposta da empresa à SEFAZ sobre uma nota. Pode ser ciência, confirmação, desconhecimento ou operação não realizada.
- **Ciência da operação**: Manifestação de que a empresa sabe que a nota existe. Libera o XML completo e não confirma a compra.
- **Confirmação da operação**: Manifestação de que a operação aconteceu. Neste projeto, só depois da entrada física.
- **Desconhecimento**: Manifestação de que a empresa não reconhece a operação da nota.
- **Operação não realizada**: Manifestação de que a empresa reconhece a operação, mas ela não se concretizou.
- **Entrada física**: Registro do almoxarifado de que o material chegou e foi conferido.
- **Fila do fiscal**: Lista de notas paradas à espera da análise do fiscal.
- **NCM**: Código que classifica o produto para fins fiscais.
- **CFOP**: Código que indica o tipo da operação da nota, de saída para o fornecedor e de entrada para a Metalúrgica Fortaleza.
- **Tabela de-para**: Tabela mantida pelo fiscal que liga cada CFOP de saída ao CFOP de entrada.
- **Rejeição 656**: Resposta de consumo indevido que a SEFAZ dá quando um CNPJ é consultado demais.

## Perguntas em aberto

- **PA-01.** Quando uma nota vem em vários CT-es, como o frete é rateado? Luciana ficou de ver com o contador. (sobre RF-12)
- **PA-02.** Qual diferença entre o valor da nota e o do pedido de compra é aceita, e o que acontece com a nota acima dela? Luciana ficou de ver com o compras. (sobre RF-14)
- **PA-03.** Como tratar as notas de fornecedor do Simples Nacional, que às vezes trazem o crédito de ICMS nas informações complementares e às vezes não trazem? (sobre RF-14)
- **PA-04.** A nota sem problema de NCM e CFOP é lançada no ERP pelo sistema, sozinho, ou por uma pessoa? O lançamento acontece antes ou depois da entrada física? (sobre RF-14)
- **PA-05.** Depois da entrada física, a confirmação da operação sai sozinha ou alguém precisa confirmar? (sobre RN-02)
- **PA-06.** Onde o almoxarifado registra a entrada física, no ERP ou no sistema novo? (sobre RN-02)
- **PA-07.** O fiscal faz o desconhecimento e a operação não realizada dentro do sistema novo ou direto na SEFAZ? Se for no sistema, ele precisa registrar quem manifestou e quando? (sobre RF-05, RN-03)
- **PA-08.** Quem recebe o alerta dos 30 dias (fiscal, almoxarifado ou os dois), e por onde chegam esse alerta e o aviso de nota cancelada (tela, e-mail)? (sobre RF-06, RF-13)
- **PA-09.** O que o fiscal pode fazer com uma nota da fila, por exemplo liberar mesmo com NCM diferente, corrigir o cadastro ou recusar a nota? (sobre RF-07, RF-10, RN-04)
- **PA-10.** Se a SEFAZ ainda tiver documentos para entregar no fim de uma consulta, o sistema pode buscar o resto em seguida ou espera a próxima hora? A espera de 1 hora foi citada para quando não há documento novo. (sobre RN-01, RN-07)
- **PA-11.** Depois da rejeição 656, esperar 1 hora basta? Alguém precisa ser avisado do bloqueio? (sobre RF-15)
- **PA-12.** Os 5 anos do XML contam a partir de qual data, e valem também para o CT-e? (sobre RNF-01)
- **PA-13.** As 1.800 notas por mês somam a matriz e a filial? O sistema deve ser preparado para um volume maior? (sobre RNF-03)
- **PA-14.** A caixa de e-mail do fiscal continua recebendo XML de fornecedor ou deixa de ser usada? (sobre RF-01)
- **PA-15.** A planilha de CFOP usada hoje, que Luciana vai mandar, deve ser a carga inicial da tabela de-para do sistema? (sobre RF-08, RF-09)
