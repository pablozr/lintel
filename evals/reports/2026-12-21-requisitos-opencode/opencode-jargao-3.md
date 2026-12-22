# Requisitos de Entrada de notas fiscais de fornecedor da Metalúrgica Fortaleza

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve buscar os documentos fiscais direto na SEFAZ pela Distribuição DF-e, consultando pelo CNPJ.

**Critérios de aceite**

- Ao consultar um CNPJ, o sistema envia a consulta à Distribuição DF-e informando esse CNPJ.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:40`

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

### RF-02

O sistema deve guardar o último NSU de cada CNPJ e continuar a consulta a partir dele.

**Critérios de aceite**

- Depois de uma consulta que retorna documentos até o NSU 100, a consulta seguinte do mesmo CNPJ solicita os documentos posteriores ao NSU 100.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:40`

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

### RF-03

O sistema deve consultar os dois CNPJs da empresa, a matriz e a filial de Joinville.

**Critérios de aceite**

- Cada rodada de consulta inclui a matriz e a filial de Joinville.

**Origem:** Luciana, reunião 2026-01-14-0930 `00:51`

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

### RF-04

O sistema deve consultar a SEFAZ de hora em hora para cada CNPJ.

**Critérios de aceite**

- Duas consultas consecutivas para o mesmo CNPJ têm intervalo de 60 minutos.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:34`

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

### RF-05

Quando a SEFAZ disponibilizar o resumo da nota, o sistema deve manifestar ciência da operação automaticamente.

**Critérios de aceite**

- Dado um resumo de nota recebido pela Distribuição DF-e, quando ele é processado, então a ciência da operação é manifestada sem ação manual.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-06

Quando a SEFAZ liberar o XML completo após a ciência da operação, o sistema deve baixar o XML.

**Critérios de aceite**

- Dada uma nota com ciência da operação manifestada, quando a SEFAZ disponibiliza o XML completo, então o sistema baixa o arquivo.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-07

Enquanto o almoxarifado não registrar a entrada física e a conferência do material, o sistema deve manter a nota sem confirmação da operação.

**Critérios de aceite**

- Uma nota com ciência da operação e sem entrada física registrada permanece sem confirmação da operação.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:59`

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

### RF-08

Quando o almoxarifado registrar a entrada física e a conferência do material, o sistema deve manifestar a confirmação da operação.

**Critérios de aceite**

- Dada uma nota com ciência da operação, quando a entrada física e a conferência são registradas, então a confirmação da operação é manifestada.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:59`

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

### RF-09

O sistema deve permitir o desconhecimento da operação e a operação não realizada somente por manifestação manual de alguém do fiscal.

**Critérios de aceite**

- Nenhuma nota recebe desconhecimento da operação ou operação não realizada sem que um usuário do fiscal analise e manifeste.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:10`

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

### RF-10

Quando uma nota ficar com ciência da operação e sem confirmação por mais de trinta dias, o sistema deve gerar um alerta.

**Critérios de aceite**

- Uma nota com ciência da operação há 31 dias e sem confirmação gera alerta; com 30 dias, ainda não gera.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:24`

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

### RF-11

Quando o NCM da nota for diferente do NCM do cadastro do produto, o sistema deve bloquear o lançamento e enviar a nota para a fila do fiscal.

**Critérios de aceite**

- Dada uma nota cujo NCM diverge do cadastro do produto, quando a nota é validada, então o lançamento é bloqueado e a nota entra na fila do fiscal.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RF-12

O sistema deve obter o CFOP de entrada a partir do CFOP de saída do fornecedor usando a tabela de-para mantida pelo fiscal.

**Critérios de aceite**

- Com a tabela de-para vigente, o CFOP de saída 5102 resulta no CFOP de entrada 1102 e o CFOP de saída 6102 resulta no CFOP de entrada 2102.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-13

Quando o CFOP de saída não estiver na tabela de-para, o sistema deve enviar a nota para a fila do fiscal sem definir o CFOP de entrada.

**Critérios de aceite**

- Dado um CFOP de saída ausente da tabela de-para, quando a nota é processada, então ela entra na fila do fiscal e o CFOP de entrada permanece vazio.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:18`

> Thiago: "E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta."

### RF-14

O sistema deve vincular o CT-e à NF-e pela chave de acesso que vem dentro do CT-e.

**Critérios de aceite**

- Dado um CT-e recebido pela distribuição com a chave de acesso de uma NF-e, então o CT-e fica vinculado a essa NF-e.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-15

Quando uma nota já lançada for cancelada, o sistema deve gerar um alerta ao fiscal sem estorno automático.

**Critérios de aceite**

- Dado um lançamento existente, quando a nota é cancelada, então o fiscal recebe o alerta e nenhum estorno é executado automaticamente.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RF-16

O sistema deve guardar o XML da nota por cinco anos.

**Critérios de aceite**

- Um XML recebido em 14/01/2026 continua disponível para consulta até 14/01/2031.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:29`

> Luciana: "Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter."

### RF-17

O sistema deve armazenar o XML no storage do ERP.

**Critérios de aceite**

- Todo XML baixado fica gravado no storage do ERP.

**Origem:** Thiago, reunião 2026-01-14-0930 `04:36`

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

## Requisitos não funcionais

### RNF-01

O sistema deve processar cerca de 1.800 notas de entrada por mês sem descartar documentos.

**Critérios de aceite**

- Com 1.800 notas recebidas no mês, o sistema processa todas sem descartar documentos.

**Origem:** inferido, ver as perguntas em aberto.

## Regras de negócio

### RN-01

O projeto cobre somente notas de entrada; a emissão de notas de saída continua no ERP e o SPED fica fora do projeto.

**Critérios de aceite**

- Nenhuma funcionalidade de emissão de nota de saída ou de geração de SPED é entregue neste projeto.

**Origem:** Luciana, reunião 2026-01-14-0930 `05:28`

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

### RN-02

O sistema deve calcular o rateio do frete fracionado quando uma nota estiver vinculada a vários CT-es.

**Critérios de aceite**

- Uma nota vinculada a dois ou mais CT-es tem o rateio do frete calculado pelo sistema, sem cálculo manual.

**Origem:** inferido, ver as perguntas em aberto.

### RN-03

O sistema deve comparar diferenças de valor entre a nota e o pedido de compra com uma tolerância definida pela empresa.

**Critérios de aceite**

- Dado um pedido de compra e uma nota com valores diferentes, o sistema calcula a diferença e a compara com a tolerância configurada.

**Origem:** inferido, ver as perguntas em aberto.

### RN-04

O sistema deve identificar se a nota de fornecedor do Simples Nacional destaca crédito de ICMS nas informações complementares.

**Critérios de aceite**

- Uma nota de fornecedor do Simples Nacional é classificada como com destaque ou sem destaque de crédito de ICMS nas informações complementares.

**Origem:** inferido, ver as perguntas em aberto.

## Glossário

- **Distribuição DF-e**: Serviço da SEFAZ usado para buscar os documentos fiscais destinados ao CNPJ.
- **NSU**: Número que identifica até onde os documentos de um CNPJ já foram consultados na SEFAZ.
- **NF-e**: Nota fiscal eletrônica de entrada recebida de fornecedor.
- **CT-e**: Conhecimento de transporte eletrônico recebido pela distribuição e vinculado à NF-e pela chave de acesso.
- **Ciência da operação**: Manifestação automática do destinatário sobre o resumo da nota, que libera o XML completo na SEFAZ.
- **Confirmação da operação**: Manifestação feita somente depois da entrada física e da conferência do material pelo almoxarifado.
- **Desconhecimento da operação**: Manifestação manual de alguém do fiscal dizendo que não reconhece a operação.
- **Operação não realizada**: Manifestação manual de alguém do fiscal informando que a operação não ocorreu.
- **Tabela de-para de CFOP**: Tabela mantida pelo fiscal que converte o CFOP de saída do fornecedor no CFOP de entrada.
- **Fila do fiscal**: Lista de notas que precisam de análise do fiscal.
- **XML**: Arquivo da nota fiscal eletrônica, guardado no storage do ERP por cinco anos.

## Perguntas em aberto

- **PA-01.** Como o frete fracionado deve ser rateado quando uma nota está vinculada a vários CT-es? (sobre RN-02)
- **PA-02.** Qual tolerância de diferença de valor entre a nota e o pedido de compra deve ser aceita e o que deve acontecer quando ela for ultrapassada? (sobre RN-03)
- **PA-03.** Como o sistema deve tratar o crédito de ICMS do fornecedor do Simples Nacional que destaca ou não destaca o crédito nas informações complementares? (sobre RN-04)
- **PA-04.** Quando o certificado A1 de homologação e o acesso ao ambiente de teste do ERP estarão disponíveis para o início do projeto? (sobre RF-01, RF-17)
- **PA-05.** Quando a planilha com a tabela de-para de CFOP usada hoje será enviada? (sobre RF-12)
- **PA-06.** Qual volume mensal de notas o sistema deve processar e qual a meta de não descarte de documentos? (sobre RNF-01)
