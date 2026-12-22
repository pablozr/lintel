# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

O sistema deve consultar a Distribuição DF-e da SEFAZ para o CNPJ da matriz e para o CNPJ da filial de Joinville.

**Critérios de aceite**

- Dado um documento novo para a matriz e outro para a filial de Joinville, quando os dois CNPJs são consultados, então o sistema recebe os dois documentos.

**Origem:** Luciana, reunião 2026-01-14-0930 `00:51`

> Luciana: "E são dois CNPJs, viu, Thiago? A matriz e a filial de Joinville. Tem que consultar os dois."

### RF-02

Quando uma consulta à Distribuição DF-e terminar, o sistema deve gravar o último NSU recebido para o CNPJ consultado.

**Critérios de aceite**

- Dado que a matriz está no NSU 100 e a filial no NSU 50, quando uma consulta da matriz termina no NSU 120, então a matriz fica com 120 e a filial continua com 50.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:58`

> Thiago: "Isso, os dois. Cada um com o seu NSU."

### RF-03

Quando uma nova consulta à Distribuição DF-e começar, o sistema deve continuar a partir do último NSU gravado para o CNPJ.

**Critérios de aceite**

- Dado o último NSU 120 gravado para a matriz, quando a próxima consulta da matriz começa, então ela pede os documentos posteriores ao NSU 120.

**Origem:** Thiago, reunião 2026-01-14-0930 `00:40`

> Thiago: "A ideia é buscar direto na SEFAZ pela Distribuição DF-e. Consulta pelo CNPJ, vai guardando o último NSU, e na próxima consulta continua de onde parou."

### RF-04

Quando chegar o resumo de uma nota, o sistema deve manifestar ciência da operação na SEFAZ automaticamente.

**Critérios de aceite**

- Dado o resumo de uma nota ainda sem manifestação, quando o sistema recebe o resumo, então a ciência da operação é enviada à SEFAZ sem ação de um usuário.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-05

Quando a SEFAZ liberar o XML completo de uma nota, o sistema deve baixar esse XML.

**Critérios de aceite**

- Dada uma nota com ciência manifestada e XML completo liberado, quando o sistema recebe o documento, então o XML completo fica gravado e associado à chave de acesso da nota.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:46`

> Luciana: "Quando chega o resumo, o sistema manifesta ciência da operação automaticamente. Aí a SEFAZ libera o XML completo e o sistema baixa."

### RF-06

Quando o almoxarifado registrar a entrada física da nota, o sistema deve enviar a confirmação da operação à SEFAZ.

**Critérios de aceite**

- Dada uma nota com ciência manifestada, quando o almoxarifado registra a entrada física, então a confirmação da operação é enviada à SEFAZ.

**Origem:** inferido, ver as perguntas em aberto.

### RF-07

Quando uma pessoa do fiscal escolher desconhecimento ou operação não realizada para uma nota, o sistema deve enviar essa manifestação à SEFAZ.

**Critérios de aceite**

- Dada uma nota em análise, quando uma pessoa do fiscal escolhe desconhecimento, então o desconhecimento é enviado à SEFAZ.
- Dada uma nota em análise, quando uma pessoa do fiscal escolhe operação não realizada, então a operação não realizada é enviada à SEFAZ.

**Origem:** inferido, ver as perguntas em aberto.

### RF-08

Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta.

**Critérios de aceite**

- Dada uma nota com ciência e sem confirmação, quando ela completa 31 dias nessa situação, então existe um alerta para essa nota.
- Dada uma nota com ciência e sem confirmação há 30 dias, quando o sistema verifica os prazos, então nenhum alerta é gerado para ela.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:24`

> Luciana: "Ah, e outra coisa: se a nota ficar com ciência e sem confirmação por mais de trinta dias, eu quero um alerta. Às vezes o material chega e o almoxarifado esquece de dar entrada."

### RF-09

Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve bloquear o lançamento da nota.

**Critérios de aceite**

- Dado um produto com NCM 7318.15.00 no cadastro e 7318.16.00 na nota, quando a nota é validada, então ela não é lançada.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RF-10

Quando uma nota for bloqueada por NCM diferente do cadastro, o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dada uma nota bloqueada por NCM diferente, quando o fiscal abre a fila, então a nota aparece nela.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:42`

> Luciana: "O principal é o NCM. Se o NCM da nota for diferente do NCM do cadastro do produto, não pode lançar. Bloqueia e vai pra fila do fiscal analisar."

### RF-11

Quando processar uma nota, o sistema deve definir o CFOP de entrada pela tabela de-para, a partir do CFOP de saída do fornecedor.

**Critérios de aceite**

- Dada a tabela com 5102 para 1102, quando chega uma nota com CFOP de saída 5102, então o CFOP de entrada é 1102.
- Dada a tabela com 6102 para 2102, quando chega uma nota com CFOP de saída 6102, então o CFOP de entrada é 2102.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-12

Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dado um CFOP de saída ausente da tabela, quando a nota é processada, então ela entra na fila do fiscal e o CFOP de entrada fica vazio.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:18`

> Thiago: "E se vier um CFOP de saída que não está na tabela, a nota vai pra fila do fiscal também. Não chuta."

### RF-13

O sistema deve permitir que o fiscal mantenha a tabela de-para de CFOP.

**Critérios de aceite**

- Dado um CFOP de saída ausente da tabela, quando uma pessoa do fiscal inclui o par de CFOP, então a próxima nota com esse CFOP de saída recebe o CFOP de entrada incluído.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:59`

> Luciana: "O CFOP de entrada sai de uma tabela de-para, a partir do CFOP de saída do fornecedor. Cinco um zero dois vira um um zero dois, seis um zero dois vira dois um zero dois, e por aí vai. Quem mantém essa tabela é o fiscal."

### RF-14

O sistema deve receber os CT-es pela Distribuição DF-e.

**Critérios de aceite**

- Dado um CT-e novo na Distribuição DF-e para um dos dois CNPJs, quando o CNPJ é consultado, então o CT-e fica gravado no sistema.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-15

Quando receber um CT-e, o sistema deve vincular o CT-e às NF-es cujas chaves de acesso estão dentro dele.

**Critérios de aceite**

- Dado um CT-e com a chave de uma NF-e já recebida, quando o CT-e chega, então ele fica vinculado a essa NF-e.
- Dado um CT-e com as chaves de três NF-es já recebidas, quando o CT-e chega, então ele fica vinculado às três.

**Origem:** Thiago, reunião 2026-01-14-0930 `03:33`

> Thiago: "Recebe. O CT-e também vem pela distribuição. Ele tem que ser vinculado à NF-e pela chave de acesso, que vem dentro do CT-e."

### RF-16

Se o fornecedor cancelar uma nota já lançada, então o sistema deve avisar o fiscal.

**Critérios de aceite**

- Dada uma nota já lançada, quando o sistema recebe o cancelamento dela, então o fiscal recebe um aviso que identifica a nota.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RF-17

Quando o fiscal decidir pela liberação de uma nota da fila, o sistema deve liberar a nota para lançamento.

**Critérios de aceite**

- Dada uma nota na fila do fiscal, quando uma pessoa do fiscal libera a nota, então a nota sai da fila e pode ser lançada.
- Dada uma nota na fila do fiscal, quando uma pessoa do fiscal escolhe desconhecimento ou operação não realizada, então a nota não é liberada para lançamento.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve fazer uma busca na Distribuição DF-e a cada 1 hora, para cada CNPJ.

**Critérios de aceite**

- Dada uma busca concluída para um CNPJ, quando chega a hora da próxima, então ela começa sem ação de um usuário.
- Dada uma consulta da matriz sem documento novo às 10:00, quando ainda não são 11:00, então o sistema não faz outra consulta para a matriz.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:34`

> Luciana: "Então de hora em hora. Não precisa ser na hora, de hora em hora tá ótimo."

### RNF-02

O sistema deve guardar o XML das notas por 5 anos.

**Critérios de aceite**

- O XML de uma nota guardada há 4 anos e 364 dias pode ser aberto e é igual ao arquivo recebido da SEFAZ.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:29`

> Luciana: "Tem que guardar o XML por cinco anos. É obrigação, se a fiscalização pedir, tem que ter."

### RNF-03

O sistema deve guardar os XMLs no storage do ERP.

**Critérios de aceite**

- Depois do download de uma nota, o arquivo XML existe no storage do ERP.

**Origem:** Thiago, reunião 2026-01-14-0930 `04:36`

> Thiago: "Eu guardo no storage do ERP, já tem espaço pra isso."

## Regras de negócio

### RN-01

A confirmação da operação só pode acontecer depois que o almoxarifado der entrada física.

**Critérios de aceite**

- Dada uma nota sem entrada física, quando alguém ou alguma rotina tenta confirmar a operação, então a confirmação não é enviada à SEFAZ.

**Origem:** Luciana, reunião 2026-01-14-0930 `01:59`

> Luciana: "Não! A confirmação só depois que o almoxarifado der entrada física. Enquanto o material não chegou e ninguém conferiu, não confirma."

### RN-02

Desconhecimento e operação não realizada são sempre manuais, feitos por alguém do fiscal depois de analisar a nota.

**Critérios de aceite**

- Nenhuma rotina automática envia desconhecimento ou operação não realizada à SEFAZ.

**Origem:** Luciana, reunião 2026-01-14-0930 `02:10`

> Luciana: "Isso nunca automático. Desconhecimento e operação não realizada é sempre manual, alguém do fiscal analisa e manifesta. Se o sistema desconhecer uma nota errada, é problema com o fornecedor."

### RN-03

O cancelamento de uma nota já lançada não gera estorno automático. O fiscal analisa e decide.

**Critérios de aceite**

- Dada uma nota lançada com estoque movimentado e pagamento programado, quando o cancelamento chega, então o lançamento, o estoque e o pagamento continuam iguais até o fiscal decidir.

**Origem:** Luciana, reunião 2026-01-14-0930 `04:14`

> Luciana: "Aí o sistema avisa o fiscal. Não estorna sozinho, de jeito nenhum. Às vezes já tem pagamento programado, tem estoque movimentado. O fiscal vê e decide."

### RN-04

O projeto cobre só a entrada de notas. Emissão de nota de saída e SPED ficam fora.

**Critérios de aceite**

- O sistema entregue não tem função para emitir nota de saída nem para gerar SPED.

**Origem:** Luciana, reunião 2026-01-14-0930 `05:28`

> Luciana: "Só entrada. Saída fica fora. E SPED também fica fora deste projeto, o contador gera do jeito que gera hoje."

## Glossário

- **NF-e**: Nota fiscal eletrônica. Neste projeto, a nota que o fornecedor emite para a Metalúrgica Fortaleza.
- **CT-e**: Conhecimento de transporte eletrônico, o documento fiscal do frete. Traz dentro dele a chave de acesso das notas transportadas.
- **Chave de acesso**: Número de 44 dígitos que identifica cada NF-e ou CT-e.
- **Distribuição DF-e**: Serviço da SEFAZ que entrega os documentos fiscais emitidos para um CNPJ.
- **Busca**: Sequência de consultas à Distribuição DF-e para um CNPJ. Termina quando uma consulta não traz documento novo.
- **NSU**: Número sequencial de cada documento na Distribuição DF-e. Cada CNPJ tem a sua sequência.
- **Rejeição 656**: Resposta de consumo indevido da SEFAZ quando um CNPJ consulta vezes demais. Insistir pode bloquear o CNPJ por um tempo.
- **Resumo da nota**: Versão reduzida da NF-e que a SEFAZ entrega antes de liberar o XML completo.
- **Ciência da operação**: Manifestação de que a empresa sabe que a nota existe. Libera o XML completo.
- **Confirmação da operação**: Manifestação de que a operação da nota aconteceu. Só ocorre depois da entrada física.
- **Desconhecimento da operação**: Manifestação de que a empresa não reconhece a compra descrita na nota.
- **Operação não realizada**: Manifestação de que a compra foi reconhecida, mas não se concretizou.
- **Entrada física**: Registro do almoxarifado de que o material chegou e foi conferido.
- **NCM**: Código que classifica a mercadoria. Consta na nota e no cadastro do produto.
- **CFOP**: Código que indica o tipo da operação fiscal, como a saída do fornecedor ou a entrada na empresa.
- **Tabela de-para de CFOP**: Tabela mantida pelo fiscal que liga cada CFOP de saída do fornecedor ao CFOP de entrada.
- **Fila do fiscal**: Lista de notas que esperam a análise do fiscal, por NCM diferente do cadastro ou CFOP fora da tabela.

## Perguntas em aberto

- **PA-01.** Quando uma nota vem em vários CT-es, como o frete deve ser rateado? Luciana vai ver com o contador. (sobre RF-15)
- **PA-02.** Qual é a tolerância entre o valor da nota e o do pedido de compra, e o que acontece com a nota que passar dela? Luciana vai ver com o compras. (sobre RF-17)
- **PA-03.** Como tratar a nota de fornecedor do Simples Nacional, com e sem o crédito de ICMS nas informações complementares? Ficou para a próxima reunião. (sobre RF-05)
- **PA-04.** Depois da entrada física, o sistema envia a confirmação sozinho ou alguém precisa mandar confirmar? (sobre RF-06, RN-01)
- **PA-05.** O almoxarifado registra a entrada física no ERP ou no sistema novo? (sobre RF-06, RN-01)
- **PA-06.** O fiscal vai manifestar desconhecimento e operação não realizada por dentro do sistema ou direto na SEFAZ? (sobre RF-07, RN-02)
- **PA-07.** Quem recebe o alerta dos 30 dias (fiscal, almoxarifado ou os dois) e por qual meio? (sobre RF-08)
- **PA-08.** Por qual meio o fiscal recebe o aviso de nota cancelada, por e-mail ou dentro do sistema? (sobre RF-16)
- **PA-09.** Na fila, o que o fiscal pode fazer com a nota? Pode liberar com o NCM diferente ou precisa antes corrigir o cadastro do produto? (sobre RF-10, RF-12, RF-17)
- **PA-10.** A nota sem divergência é lançada no ERP automaticamente ou por uma pessoa? (sobre RF-09, RF-17)
- **PA-11.** Os 5 anos contam a partir de qual data, e valem também para o XML do CT-e? O que fazer com o arquivo depois desse prazo? (sobre RNF-02)
- **PA-12.** Quais dados da nota o fiscal precisa ver na fila para fazer a análise? (sobre RF-10, RF-12)
- **PA-13.** A nota com CFOP de saída fora da tabela também fica impedida de ser lançada até o fiscal analisar, como a nota com NCM diferente? (sobre RF-12)
- **PA-14.** O que o sistema deve fazer quando o CT-e chega antes da NF-e que ele cita? (sobre RF-15)
- **PA-15.** O sistema precisa registrar qual pessoa do fiscal manifestou o desconhecimento ou a operação não realizada? (sobre RN-02)
- **PA-16.** O intervalo entre buscas pode passar um pouco de 1 hora, para respeitar a espera que a SEFAZ exige depois de uma consulta sem documento novo? Se puder, até quantos minutos? (sobre RNF-01)
