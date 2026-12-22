# Requisitos de Instituto Mesa Farta

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o voluntário registrar uma coleta no celular, o sistema deve gravar o parceiro, a categoria e a quantidade de caixas.

**Critérios de aceite**

- Dado um voluntário logado, quando ele registrar uma coleta com parceiro, categoria e 5 caixas, então o sistema grava os três dados no registro.

**Origem:** Heloísa, reunião 2026-02-03-1500 `02:45`

> Heloísa: "Melhor. Fica assim então, quem registra é o voluntário na coleta. Esquece o portal."

### RF-02

Quando a doação chegar ao galpão, o sistema deve registrar o peso recebido por categoria.

**Critérios de aceite**

- Quando 12,5 kg de hortifruti forem lançados na chegada, então o sistema grava 12,5 kg nessa categoria.

**Origem:** Você, reunião 2026-02-03-1500 `03:03`

> Você: "Perfeito. Registro das caixas na coleta e o peso na chegada ao galpão."

### RF-03

O sistema deve exigir login individual de cada voluntário.

**Critérios de aceite**

- Dado que dois voluntários usam o próprio celular, quando cada um registrar uma coleta, então cada coleta fica vinculada ao login do voluntário que a lançou.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-04

O sistema deve registrar a data de validade dos itens que têm etiqueta.

**Critérios de aceite**

- Durante a separação, quando o voluntário informar a validade de um item com etiqueta, então o sistema grava a data informada.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:27`

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

### RF-05

Quando faltarem dois dias para o vencimento de um item, o sistema deve emitir um aviso.

**Critérios de aceite**

- Dado um item com validade registrada para daqui a dois dias, quando o sistema calcular os avisos, então ele emite o aviso de vencimento.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:13`

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

### RF-06

O sistema deve ordenar a separação pelo vencimento, saindo primeiro o que vence primeiro.

**Critérios de aceite**

- Com lotes vencendo em 10/02, 08/02 e 12/02, a lista de separação mostra primeiro o de 08/02, depois o de 10/02 e por último o de 12/02.

**Origem:** Wagner, reunião 2026-02-03-1500 `04:18`

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

### RF-07

Quando um item for descartado, o sistema deve registrar o peso descartado e o motivo.

**Critérios de aceite**

- Quando um descarte de 8 kg por vencimento for registrado, então o sistema grava o peso de 8 kg e o motivo informado.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-08

O sistema deve manter, no cadastro de cada entidade, a quantidade de pessoas atendidas.

**Critérios de aceite**

- Ao cadastrar uma entidade com 120 pessoas atendidas, o sistema grava 120 no cadastro.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-09

O sistema deve sugerir a divisão dos alimentos de forma proporcional ao número de pessoas atendidas por entidade.

**Critérios de aceite**

- Com 100 kg disponíveis e duas entidades que atendem 20 e 120 pessoas, a sugestão é 14,29 kg para a primeira e 85,71 kg para a segunda.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-10

O sistema deve permitir que a coordenadora ajuste a divisão sugerida antes de fechá-la.

**Critérios de aceite**

- Dada uma sugestão de divisão, quando a coordenadora alterar a quantidade de uma entidade e fechar a divisão, então o sistema mantém o valor ajustado.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-11

O sistema deve gerar, todo mês, um relatório em PDF por doador com os quilos doados.

**Critérios de aceite**

- Com doações de dois doadores no mês, o sistema gera um PDF para cada doador com os quilos doados no mês.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:19`

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

### RF-12

Quando a conexão com a internet voltar no galpão, o sistema deve enviar os dados registrados offline.

**Critérios de aceite**

- Dado que uma coleta foi registrada sem internet, quando o sinal voltar, então o sistema envia essa coleta ao servidor.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-13

O sistema deve gravar automaticamente a data e a hora de cada coleta, pesagem e descarte.

**Critérios de aceite**

- Uma coleta registrada em 03/02/2026 às 09:15 fica gravada com essa data e hora.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve permitir o registro de coletas, pesos e descartes sem conexão com a internet no galpão.

**Critérios de aceite**

- Com o celular em modo avião no galpão, uma coleta é registrada e fica pendente de envio.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RNF-02

O sistema deve funcionar no celular de cada voluntário.

**Critérios de aceite**

- Cada voluntário abre a tela de coleta e registra uma coleta no próprio celular.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RNF-03

O sistema deve manter os registros feitos offline guardados no celular até o envio, mesmo se o aplicativo for fechado.

**Critérios de aceite**

- Uma coleta registrada sem internet continua pendente depois de fechar e reabrir o aplicativo.

**Origem:** inferido, ver as perguntas em aberto.

## Regras de negócio

### RN-01

As retiradas de alimentos pelas entidades acontecem somente às terças e quintas-feiras.

**Critérios de aceite**

- Uma retirada registrada numa terça ou quinta-feira é aceita; numa quarta-feira é recusada.

**Origem:** Heloísa, reunião 2026-02-03-1500 `01:56`

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

### RN-02

O cadastro de cada entidade deve ser renovado todo ano, com a documentação.

**Critérios de aceite**

- A renovação do cadastro de uma entidade só é aceita com a documentação registrada.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RN-03

Entidade com cadastro vencido não pode retirar alimentos até renovar o cadastro.

**Critérios de aceite**

- Com o cadastro vencido, a entidade não consegue registrar retirada; depois da renovação, a retirada é liberada.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RN-04

Quem registra a coleta é o voluntário; não haverá portal para os supermercados.

**Critérios de aceite**

- Nenhum parceiro acessa o sistema para cadastrar doação; toda coleta é lançada por um voluntário.

**Origem:** Heloísa, reunião 2026-02-03-1500 `02:45`

> Heloísa: "Melhor. Fica assim então, quem registra é o voluntário na coleta. Esquece o portal."

### RN-05

A rota das coletas fica com o Wagner; o sistema não calcula nem otimiza rotas.

**Critérios de aceite**

- O sistema não calcula nem sugere rota de coleta.

**Origem:** Wagner, reunião 2026-02-03-1500 `06:39`

> Wagner: "Não precisa, não. Eu faço essa rota há seis anos, sei de cor onde tem fila e onde dá pra parar. Isso aí não."

### RN-06

O escopo do sistema é só comida; doação em dinheiro e escala de voluntários ficam fora.

**Critérios de aceite**

- O sistema não registra doação em dinheiro nem escala de voluntários.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:58`

> Heloísa: "Isso fica pra depois. E doação em dinheiro também não entra, isso quem cuida é a contadora. Agora é só a comida."

### RN-07

A soma das quantidades distribuídas às entidades não pode ultrapassar o total disponível no galpão.

**Critérios de aceite**

- Ao tentar fechar uma divisão cuja soma passa do total disponível, o sistema recusa o fechamento.

**Origem:** inferido, ver as perguntas em aberto.

## Glossário

- **Parceiro**: Supermercado ou padaria que doa alimentos ao instituto. São 18 parceiros.
- **Entidade**: Creche, asilo ou casa de acolhida cadastrada que retira alimentos no galpão. São 35 entidades.
- **Coleta**: Retirada de caixas de doação em um parceiro, registrada pelo voluntário no celular.
- **Descarte**: Alimento que venceu ou não pode ser distribuído, registrado com peso e motivo.
- **Galpão**: Local onde as doações chegam, são pesadas e ficam guardadas até a retirada pelas entidades.
- **Doador**: Parceiro que doa alimentos e recebe o relatório mensal em PDF com os quilos doados.
- **Hortifruti**: Frutas, verduras e legumes doados, que chegam sem etiqueta de validade.
- **Divisão proporcional**: Rateio dos alimentos entre as entidades na proporção do número de pessoas atendidas.

## Perguntas em aberto

- **PA-01.** Como o sistema deve registrar a validade do hortifruti, que não tem etiqueta? (sobre RF-04)
- **PA-02.** Quem mais pode ajustar a divisão quando Heloísa estiver de férias? (sobre RF-10)
- **PA-03.** As entidades poderão ver o que há no galpão antes de vir retirar? (sobre RN-01)
- **PA-04.** Quem vai montar a lista atualizada das entidades com o número de pessoas atendidas? (sobre RF-08)
- **PA-05.** Por qual canal e para quem o aviso de vencimento de dois dias deve ser enviado? (sobre RF-05)
- **PA-06.** Como funciona o login individual no celular do voluntário, com usuário e senha, código ou outro método? (sobre RF-03)
- **PA-07.** Entidades com cadastro vencido entram no cálculo da divisão proporcional? (sobre RF-09, RN-03)
- **PA-08.** A data e a hora de coleta, pesagem e descarte devem ser gravadas automaticamente pelo sistema? (sobre RF-13)
- **PA-09.** Os registros feitos offline devem continuar guardados no celular se o aplicativo for fechado? (sobre RNF-03)
- **PA-10.** O limite da soma da divisão é o total disponível por categoria ou o total geral do galpão? (sobre RN-07)
- **PA-11.** O motivo do descarte é escolhido de uma lista fixa ou digitado em texto livre? (sobre RF-07)
- **PA-12.** A validade do cadastro é de 12 meses a partir da renovação ou do ano civil, e quais documentos são exigidos na renovação? (sobre RN-02)
- **PA-13.** Como o voluntário faz login individual e como o sistema o identifica quando o celular está sem internet no galpão? (sobre RF-03, RNF-01)
