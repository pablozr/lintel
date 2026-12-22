# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve consultar a Distribuição DF-e da SEFAZ por CNPJ, guardar o último NSU recebido e, na consulta seguinte, continuar a partir desse NSU.

**Critérios de aceite**

- Dado um CNPJ com último NSU 100 gravado, quando o sistema fizer a consulta seguinte, então ele continua a leitura a partir desse NSU e atualiza o NSU com o último documento recebido.
- O sistema não reprocessa documentos já retornados em consultas anteriores do mesmo CNPJ.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:40`

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

### RF-02

O sistema deve consultar a Distribuição DF-e para os dois CNPJs da empresa: a matriz e a filial de Joinville.

**Critérios de aceite**

- Em cada ciclo, o sistema faz uma consulta para o CNPJ da matriz e uma consulta para o CNPJ da filial de Joinville.

**Origem:** Luciana, reunião 2026-01-14-0930 `00:51`

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

### RF-03

O sistema deve manter um último NSU distinto para cada CNPJ.

**Critérios de aceite**

- Um documento recebido para a filial atualiza apenas o NSU da filial e mantém o NSU da matriz inalterado.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:58`

> Thiago: "Isso, os dois. Cada um com o seu NSU."

### RF-04

Quando chegar o resumo de uma NF-e pela Distribuição DF-e, o sistema deve manifestar automaticamente a ciência da operação.

**Critérios de aceite**

- Dado um resumo de NF-e recebido, quando ele for processado, então o sistema registra a manifestação de ciência da operação sem intervenção do fiscal.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-05

Quando a SEFAZ liberar o XML completo da NF-e, o sistema deve baixar o XML completo.

**Critérios de aceite**

- Dado um resumo com ciência da operação manifestada, quando a SEFAZ disponibilizar o XML completo, então o sistema baixa o XML completo e o associa à NF-e.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-06

Enquanto o almoxarifado não registrar a entrada física dos materiais, o sistema deve manter a NF-e sem confirmação da operação.

**Critérios de aceite**

- Enquanto o almoxarifado não registrar a entrada física, a NF-e permanece sem confirmação da operação.
- Depois que o almoxarifado registrar a entrada física, a confirmação da operação fica liberada para manifestação.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:59`

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

### RF-07

O sistema deve permitir que o fiscal manifeste manualmente o desconhecimento da operação e a operação não realizada, sem manifestação automática desses eventos.

**Critérios de aceite**

- O sistema não envia desconhecimento da operação nem operação não realizada sem comando explícito de um usuário do fiscal.
- Após o comando do fiscal, o sistema envia a manifestação escolhida.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:10`

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

### RF-08

Quando uma NF-e ficar com ciência da operação e sem confirmação por mais de 30 dias, o sistema deve gerar um alerta ao fiscal.

**Critérios de aceite**

- Uma NF-e com ciência da operação há 31 dias e sem confirmação gera alerta ao fiscal; uma NF-e com ciência há 30 dias e sem confirmação não gera alerta.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:24`

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

### RF-09

Quando o NCM da NF-e for diferente do NCM cadastrado para o produto, o sistema deve bloquear o lançamento da nota e enviá-la para a fila do fiscal.

**Critérios de aceite**

- Dado um produto cujo NCM cadastrado difere do NCM informado na NF-e, quando a nota for validada, então o lançamento é bloqueado e a nota é enviada para a fila do fiscal.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RF-10

O sistema deve obter o CFOP de entrada da NF-e a partir de uma tabela de-para mantida pelo fiscal, usando o CFOP de saída do fornecedor.

**Critérios de aceite**

- Com a tabela de-para contendo 5102 para 1102 e 6102 para 2102, uma NF-e com CFOP de saída 5102 recebe CFOP de entrada 1102 e uma NF-e com CFOP de saída 6102 recebe CFOP de entrada 2102.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-11

Quando o CFOP de saída do fornecedor não constar da tabela de-para, o sistema deve enviar a NF-e para a fila do fiscal sem preencher o CFOP de entrada.

**Critérios de aceite**

- Dado um CFOP de saída ausente da tabela de-para, quando a NF-e for validada, então o CFOP de entrada não é preenchido e a nota é enviada para a fila do fiscal.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:18`

> Thiago: "E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta."

### RF-12

O sistema deve vincular o CT-e à NF-e pela chave de acesso presente no CT-e.

**Critérios de aceite**

- Dado um CT-e recebido com a chave de acesso de uma NF-e, quando o CT-e for processado, então ele é vinculado à NF-e dessa chave.
- Um CT-e que contém as chaves de acesso de várias NF-e é vinculado a todas elas.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-13

Quando uma NF-e lançada for cancelada, o sistema deve gerar um alerta ao fiscal sem realizar estorno automático.

**Critérios de aceite**

- Dado uma NF-e lançada que é cancelada, quando o cancelamento for identificado, então o fiscal recebe um alerta e nenhum estorno é feito automaticamente.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RF-14

O sistema deve identificar as NF-e emitidas por fornecedores optantes do Simples Nacional.

**Critérios de aceite**

- Dado uma NF-e cujo emitente é optante do Simples Nacional, quando a nota for recebida, então ela é marcada como nota de fornecedor do Simples Nacional.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve consultar a Distribuição DF-e para cada CNPJ em intervalos de 60 minutos, sem consultas em intervalo inferior a 1 hora.

**Critérios de aceite**

- Com o serviço ativo, cada CNPJ é consultado uma vez por hora.
- Duas consultas consecutivas para o mesmo CNPJ nunca têm intervalo inferior a 1 hora.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:34`

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

### RNF-02

O sistema deve guardar o XML de cada NF-e por cinco anos.

**Critérios de aceite**

- Um XML cuja guarda tenha iniciado em uma data D permanece disponível até D + 5 anos e pode ser descartado depois desse prazo.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:29`

> Luciana: "Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter."

### RNF-03

O sistema deve armazenar o XML de cada NF-e no storage do ERP.

**Critérios de aceite**

- Um XML de NF-e recebido é gravado no storage do ERP e pode ser recuperado a partir dele.

**Origem:** Thiago, reunião 2026-01-14-0930 `04:36`

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

## Regras de negócio

### RN-01

A emissão de nota de saída continua no ERP e fica fora deste projeto; o projeto cobre somente a entrada de NF-e.

**Critérios de aceite**

- A entrega não inclui funcionalidades de emissão de nota de saída.

**Origem:** Thiago, reunião 2026-01-14-0930 `05:17`

> Thiago: "Uma coisa, Rafael, só pra não ter dúvida: isso é só entrada, né? Emissão de nota de saída continua no ERP, a gente não mexe."

### RN-02

A geração do SPED fica fora deste projeto e continua como hoje, pelo contador.

**Critérios de aceite**

- A entrega não inclui geração de SPED; o contador continua gerando o SPED do jeito atual.

**Origem:** Luciana, reunião 2026-01-14-0930 `05:28`

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

### RN-03

A tabela de-para de CFOP é mantida pelo fiscal.

**Critérios de aceite**

- Somente o fiscal pode incluir, alterar ou excluir entradas da tabela de-para de CFOP.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RN-04

O frete de uma NF-e vinculada a mais de um CT-e deve ser rateado entre os CT-es vinculados.

**Critérios de aceite**

- Uma NF-e vinculada a dois CT-es tem o valor do frete distribuído entre os dois CT-es.

**Origem:** inferido, ver as perguntas em aberto.

### RN-05

O valor total da NF-e deve ser comparado com o valor do pedido de compra correspondente.

**Critérios de aceite**

- Dado um pedido de compra e a NF-e correspondente, quando a NF-e for processada, então a diferença entre o valor da NF-e e o valor do pedido de compra é calculada.

**Origem:** inferido, ver as perguntas em aberto.

## Glossário

- **NF-e**: Nota Fiscal Eletrônica emitida pelo fornecedor e recebida na entrada.
- **Distribuição DF-e**: Serviço da SEFAZ que disponibiliza ao CNPJ os documentos fiscais eletrônicos destinados a ele.
- **NSU**: Número Sequencial Único que controla a posição de leitura na Distribuição DF-e.
- **CT-e**: Conhecimento de Transporte Eletrônico recebido pela Distribuição DF-e e vinculado à NF-e pela chave de acesso.
- **Chave de acesso**: Identificador da NF-e que aparece dentro do CT-e e permite o vínculo entre os dois documentos.
- **NCM**: Código fiscal do produto, conferido entre a NF-e e o cadastro do produto.
- **CFOP**: Código fiscal de operação e prestação; na entrada, é obtido pela tabela de-para a partir do CFOP de saída do fornecedor.
- **Manifestação do destinatário**: Eventos do destinatário na NF-e, como ciência da operação, confirmação da operação, desconhecimento da operação e operação não realizada.
- **Storage do ERP**: Armazenamento do ERP onde o XML da NF-e fica guardado por cinco anos.

## Perguntas em aberto

- **PA-01.** Como o sistema deve ratear o frete quando uma NF-e estiver vinculada a vários CT-es, já que hoje cada pessoa faz de um jeito? (sobre RN-04)
- **PA-02.** Qual tolerância de diferença de valor entre a NF-e e o pedido de compra o sistema deve aceitar e o que fazer quando a diferença a exceder? (sobre RN-05)
- **PA-03.** Como o sistema deve tratar o crédito de ICMS das NF-e de fornecedores do Simples Nacional, com ou sem destaque nas informações complementares? (sobre RF-14)
- **PA-04.** Depois que o almoxarifado registrar a entrada física, a confirmação da operação deve ser manifestada automaticamente pelo sistema ou manualmente pelo fiscal? (sobre RF-06)
- **PA-05.** Os cinco anos de guarda do XML contam a partir de qual evento: recebimento da NF-e, emissão da NF-e ou outro? (sobre RNF-02)
