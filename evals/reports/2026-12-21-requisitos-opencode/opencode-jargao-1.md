# Requisitos de Entrada de notas de fornecedor da Metalúrgica Fortaleza

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve buscar as NF-e na SEFAZ pela Distribuição DF-e, consultando por CNPJ.

**Critérios de aceite**

- Dado um CNPJ configurado, quando a rotina de busca roda, então o sistema chama a Distribuição DF-e com esse CNPJ e registra os documentos retornados.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:40`

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

### RF-02

O sistema deve consultar os dois CNPJs da empresa, a matriz e a filial de Joinville.

**Critérios de aceite**

- Quando a rotina de busca roda, então os dois CNPJs são consultados na mesma execução.

**Origem:** Luciana, reunião 2026-01-14-0930 `00:51`

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

### RF-03

O sistema deve guardar o último NSU de cada CNPJ e continuar a consulta a partir dele.

**Critérios de aceite**

- Dado um CNPJ com último NSU 1000, quando a busca roda, então a consulta começa no NSU 1001.
- Os NSUs da matriz e da filial ficam guardados separadamente.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:58`

> Thiago: "Isso, os dois. Cada um com o seu NSU."

### RF-04

O sistema deve consultar a SEFAZ de hora em hora.

**Critérios de aceite**

- Duas consultas ao mesmo CNPJ ficam separadas por 60 minutos.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:34`

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

### RF-05

Quando chegar o resumo de uma NF-e, o sistema deve manifestar ciência da operação automaticamente.

**Critérios de aceite**

- Dado um resumo de NF-e recebido, quando o resumo é gravado, então o sistema envia a manifestação de ciência da operação sem ação de usuário.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-06

Quando a SEFAZ liberar o XML completo de uma nota com ciência registrada, o sistema deve baixar o XML.

**Critérios de aceite**

- Dado um resumo com ciência registrada, quando a SEFAZ libera o XML completo, então o XML fica gravado no sistema.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-07

O sistema deve confirmar a operação da NF-e somente depois que o almoxarifado registrar a entrada física do material.

**Critérios de aceite**

- Dado um resumo com ciência e sem entrada física, então a operação não é confirmada.
- Quando o almoxarifado registra a entrada física, então o sistema envia a confirmação da operação.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:59`

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

### RF-08

O sistema deve deixar desconhecimento e operação não realizada apenas para manifestação manual de alguém do fiscal.

**Critérios de aceite**

- Uma NF-e recebida não recebe desconhecimento nem operação não realizada sem ação de um usuário do fiscal.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:10`

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

### RF-09

Quando uma NF-e ficar com ciência e sem confirmação por mais de 30 dias, o sistema deve gerar um alerta.

**Critérios de aceite**

- Dado um resumo com ciência registrada em 01/01 e sem confirmação, quando completam 31 dias, então o fiscal recebe o alerta.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:24`

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

### RF-10

Se o NCM da nota for diferente do NCM do cadastro do produto, então o sistema deve bloquear o lançamento e enviar a nota para a fila do fiscal.

**Critérios de aceite**

- Dado um item com NCM da nota diferente do NCM do cadastro, quando a nota é processada, então o lançamento é bloqueado e a nota aparece na fila do fiscal.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RF-11

O sistema deve converter o CFOP de saída do fornecedor para o CFOP de entrada pela tabela de-para mantida pelo fiscal.

**Critérios de aceite**

- Dado o CFOP de saída 5102, quando a nota é processada, então o CFOP de entrada gravado é 1102.
- Dado o CFOP de saída 6102, quando a nota é processada, então o CFOP de entrada gravado é 2102.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-12

Se o CFOP de saída não estiver na tabela de-para, então o sistema deve enviar a nota para a fila do fiscal sem converter o CFOP.

**Critérios de aceite**

- Dado um CFOP de saída fora da tabela, quando a nota é processada, então nenhum CFOP de entrada é gravado e a nota fica na fila do fiscal.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:18`

> Thiago: "E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta."

### RF-13

O sistema deve receber o CT-e pela Distribuição DF-e e vinculá-lo à NF-e pela chave de acesso que vem no CT-e.

**Critérios de aceite**

- Dado um CT-e com a chave de uma NF-e já recebida, quando o CT-e é processado, então o CT-e fica vinculado a essa NF-e.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-14

Quando uma NF-e já lançada for cancelada, o sistema deve gerar um alerta para o fiscal.

**Critérios de aceite**

- Dado um lançamento existente, quando chega o cancelamento da NF-e, então o fiscal recebe um alerta com a nota cancelada.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RF-15

O sistema deve guardar o XML de cada nota recebida por cinco anos.

**Critérios de aceite**

- Um XML recebido em 01/01/2026 continua disponível para consulta em 31/12/2030.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:29`

> Luciana: "Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter."

### RF-16

O sistema deve comparar o valor total da NF-e com o valor do pedido de compra e mostrar a diferença.

**Critérios de aceite**

- Dado um pedido de compra de R$ 10.000,00, quando chega uma nota de R$ 10.050,00, então o sistema mostra a diferença de R$ 50,00.

**Origem:** inferido, ver as perguntas em aberto.

### RF-17

O sistema deve identificar no lançamento as notas de fornecedor do Simples Nacional.

**Critérios de aceite**

- Dado um fornecedor do Simples Nacional, quando a nota é lançada, então o lançamento fica identificado como Simples Nacional.
- Dado um fornecedor que não é do Simples Nacional, então o lançamento não fica identificado como Simples Nacional.

**Origem:** inferido, ver as perguntas em aberto.

### RF-18

O sistema deve armazenar os XMLs das notas recebidas no storage do ERP.

**Critérios de aceite**

- Após o download, o XML de cada nota fica gravado no storage do ERP.

**Origem:** Thiago, reunião 2026-01-14-0930 `04:36`

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

### RF-19

O sistema deve vincular um CT-e com várias notas a cada NF-e cuja chave de acesso está no CT-e.

**Critérios de aceite**

- Dado um CT-e com as chaves de três NF-e já recebidas, quando o CT-e é processado, então ele fica vinculado às três NF-e.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:49`

> Thiago: "Hum... Um CT-e com várias notas é tranquilo, a chave de cada uma tá lá. Agora uma nota em vários CT-es... Luciana, como vocês rateiam?"

## Requisitos não funcionais

### RNF-01

O sistema deve processar 1.800 notas de fornecedor por mês.

**Critérios de aceite**

- Em um mês com 1.800 notas recebidas, todas ficam registradas e nenhuma é descartada.

**Origem:** Luciana, reunião 2026-01-14-0930 `00:16`

> Luciana: "Hoje o fornecedor manda o XML da NF-e por e-mail, pra uma caixa do fiscal. São umas mil e oitocentas notas por mês. E tem fornecedor que esquece de mandar, aí a nota só aparece quando chega o boleto, e a gente perde nota."

## Regras de negócio

### RN-01

Se a SEFAZ retornar a rejeição 656 (consumo indevido), então o sistema deve esperar uma hora antes de consultar o mesmo CNPJ de novo.

**Critérios de aceite**

- Depois de uma rejeição 656, a próxima consulta ao mesmo CNPJ acontece 60 minutos depois.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:16`

> Luciana: "Dá a rejeição seis cinco seis, consumo indevido. Se você consulta e não tem documento novo, tem que esperar uma hora. Se ficar martelando, eles bloqueiam o CNPJ por um tempo. Aconteceu com o sistema antigo."

### RN-02

Quando uma NF-e lançada for cancelada, o sistema deve manter o lançamento e o estoque sem alteração até o fiscal decidir.

**Critérios de aceite**

- Um cancelamento gera alerta e não estorna o lançamento nem o movimento de estoque.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RN-03

Somente o fiscal pode alterar a tabela de-para de CFOP.

**Critérios de aceite**

- Um usuário sem perfil fiscal não consegue incluir, alterar nem excluir linha da tabela de-para.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RN-04

O sistema deve cobrir apenas a entrada de notas; a emissão de nota de saída e o SPED continuam no ERP e com o contador.

**Critérios de aceite**

- O sistema não tem função de emissão de nota de saída nem de geração de SPED.

**Origem:** Luciana, reunião 2026-01-14-0930 `05:28`

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

## Glossário

- **NF-e**: Nota fiscal eletrônica emitida pelo fornecedor na venda do material.
- **CT-e**: Conhecimento de transporte eletrônico que acompanha o frete.
- **Distribuição DF-e**: Serviço da SEFAZ que entrega os documentos eletrônicos destinados a um CNPJ.
- **NSU**: Número sequencial único que marca a posição da consulta na Distribuição DF-e.
- **Ciência da operação**: Manifestação do destinatário que informa conhecer a NF-e e libera o XML completo.
- **Confirmação da operação**: Manifestação do destinatário confirmando que a operação aconteceu.
- **Desconhecimento da operação**: Manifestação do destinatário informando que não reconhece a NF-e.
- **Operação não realizada**: Manifestação do destinatário informando que a operação não aconteceu.
- **NCM**: Código que classifica o produto na nota fiscal.
- **CFOP**: Código fiscal que indica a natureza da operação.
- **Tabela de-para**: Tabela mantida pelo fiscal que converte o CFOP de saída do fornecedor no CFOP de entrada.
- **Fila do fiscal**: Lista de notas que o fiscal precisa analisar manualmente.
- **Rejeição 656**: Recusa da SEFAZ por consumo indevido, quando o CNPJ consulta mais do que o permitido.

## Perguntas em aberto

- **PA-01.** Como ratear o frete quando uma nota estiver em vários CT-es? (sobre RF-13)
- **PA-02.** Qual é a tolerância para diferença de valor entre a nota e o pedido de compra? (sobre RF-16)
- **PA-03.** Como tratar o crédito de ICMS de fornecedor do Simples Nacional, que às vezes vem nas informações complementares e às vezes não vem? (sobre RF-17)
