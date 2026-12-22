# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o voluntário fizer a coleta, o sistema deve registrar no celular dele o parceiro, a categoria e a quantidade de caixas.

**Critérios de aceite**

- Dado um voluntário logado no celular, quando ele informar parceiro, categoria e quantidade de caixas, então a coleta fica gravada com os três dados.

**Origem:** Você, reunião 2026-02-03-1500 `02:35`

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

### RF-02

O sistema deve exigir login individual de cada voluntário.

**Critérios de aceite**

- Cada coleta registrada fica vinculada ao nome do voluntário que fez o login.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-03

Quando a coleta chegar ao galpão e for pesada na balança, o sistema deve registrar o peso por categoria.

**Critérios de aceite**

- Dada uma coleta que chegou ao galpão, quando o peso de cada categoria for lançado, então o sistema grava a quantidade em quilos por categoria.

**Origem:** Wagner, reunião 2026-02-03-1500 `02:54`

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

### RF-04

Quando a conexão com a internet voltar, o sistema deve enviar os registros feitos sem conexão.

**Critérios de aceite**

- Com registros pendentes no celular, quando o sinal de internet voltar, então o sistema envia todos eles ao servidor.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-05

Quando o voluntário separar no galpão um item com etiqueta de validade, o sistema deve registrar a data de validade da etiqueta.

**Critérios de aceite**

- Dado um item com etiqueta de validade, quando a separação no galpão for registrada, então a data de validade fica salva no item.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:27`

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

### RF-06

O sistema deve registrar a validade dos hortifruti, que não têm etiqueta com data.

**Critérios de aceite**

- Dado um lote de hortifruti sem etiqueta, quando ele for registrado no galpão, então o lote fica com uma data de validade preenchida.

**Origem:** inferido, ver as perguntas em aberto.

### RF-07

O sistema deve avisar dois dias antes da data de validade dos itens.

**Critérios de aceite**

- Dado um item que vence em 10/03, quando faltar dois dias para a validade, então o sistema emite o aviso em 08/03.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:13`

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

### RF-08

O sistema deve listar os itens para separação do que vence primeiro para o que vence por último.

**Critérios de aceite**

- Com dois itens, um vencendo em 10/03 e outro em 15/03, a lista de separação mostra o de 10/03 antes do de 15/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `04:18`

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

### RF-09

O sistema deve registrar cada descarte de alimento com peso e motivo.

**Critérios de aceite**

- Quando o descarte de um alimento for registrado com peso em quilos e motivo, então o sistema grava os dois dados.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-10

O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende.

**Critérios de aceite**

- Quando o número de pessoas atendidas por uma entidade for informado no cadastro, então o valor fica salvo nesse cadastro.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:08`

> Heloísa: "Hoje eu divido igual pra todo mundo. Mas não é justo, tem creche com vinte crianças e casa de acolhida com cento e vinte pessoas."

### RF-11

O sistema deve sugerir a divisão dos alimentos de forma proporcional ao número de pessoas atendidas por cada entidade.

**Critérios de aceite**

- Dadas duas entidades, uma com 20 pessoas atendidas e outra com 120, a divisão sugerida fica na proporção de 1 para 6.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:08`

> Heloísa: "Hoje eu divido igual pra todo mundo. Mas não é justo, tem creche com vinte crianças e casa de acolhida com cento e vinte pessoas."

### RF-12

O sistema deve permitir o ajuste manual da divisão sugerida antes de fechá-la.

**Critérios de aceite**

- Dada uma divisão sugerida, quando as quantidades de uma ou mais entidades forem alteradas e a divisão for fechada, então o sistema grava a divisão ajustada.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:08`

> Heloísa: "Hoje eu divido igual pra todo mundo. Mas não é justo, tem creche com vinte crianças e casa de acolhida com cento e vinte pessoas."

### RF-13

Quando o cadastro de uma entidade for renovado, o sistema deve registrar a documentação entregue e a nova validade.

**Critérios de aceite**

- Quando o cadastro de uma entidade for renovado, então o sistema registra a documentação e a nova data de validade.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RF-14

O sistema deve gerar, todo mês, um relatório em PDF por doador, com a quantidade de quilos doada por ele no mês.

**Critérios de aceite**

- Dado um doador com 100 kg doados em março, quando o relatório de março for gerado, então o PDF desse doador informa 100 kg.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:19`

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

## Requisitos não funcionais

### RNF-01

O sistema deve permitir, no galpão, o registro de coletas, pesos, validades e descartes mesmo sem conexão com a internet.

**Critérios de aceite**

- Sem sinal de internet no galpão, os registros de coleta, peso, validade e descarte são concluídos e guardados no aparelho.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RNF-02

O sistema deve sincronizar os registros pendentes em até 5 minutos após a volta do sinal de internet.

**Critérios de aceite**

- Com 50 registros feitos sem conexão, quando o sinal voltar, então todos chegam ao servidor em até 5 minutos.

**Origem:** inferido, ver as perguntas em aberto.

## Regras de negócio

### RN-01

O cadastro de cada entidade deve ser renovado todo ano, com a documentação.

**Critérios de aceite**

- Um cadastro renovado em 10/03/2026 fica válido até 10/03/2027.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RN-02

A entidade com cadastro vencido não pode retirar alimentos até renovar o cadastro com a documentação.

**Critérios de aceite**

- Dada uma entidade com cadastro vencido, quando ela tentar retirar alimentos, então o sistema bloqueia a retirada até a renovação do cadastro.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RN-03

As retiradas de alimentos no galpão são atendidas somente às terças e quintas-feiras, dias em que há voluntário para atender.

**Critérios de aceite**

- Não há atendimento de retirada no galpão em nenhum outro dia da semana fora terça-feira ou quinta-feira.

**Origem:** Heloísa, reunião 2026-02-03-1500 `01:56`

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

### RN-04

A rota da Kombi não é otimizada pelo sistema e continua sendo definida por Wagner.

**Critérios de aceite**

- O sistema não calcula nem sugere rota para as coletas.

**Origem:** Wagner, reunião 2026-02-03-1500 `06:39`

> Wagner: "Não precisa, não. Eu faço essa rota há seis anos, sei de cor onde tem fila e onde dá pra parar. Isso aí não."

### RN-05

Escala de voluntários e doação em dinheiro ficam fora do escopo do sistema nesta etapa.

**Critérios de aceite**

- O sistema não inclui escala de voluntários nem registro de doação em dinheiro.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:58`

> Heloísa: "Isso fica pra depois. E doação em dinheiro também não entra, isso quem cuida é a contadora. Agora é só a comida."

## Glossário

- **Coleta**: Retirada de alimentos em um parceiro, registrada pelo voluntário na hora.
- **Parceiro**: Supermercado ou padaria que doa alimentos ao instituto; hoje são 18.
- **Doador**: Parceiro que doa alimentos e recebe o relatório mensal em PDF com os quilos doados.
- **Voluntário**: Pessoa que faz as coletas com a Kombi e registra cada uma no próprio celular.
- **Entidade**: Creche, asilo ou casa de acolhida cadastrada que retira alimentos no galpão; hoje são 35.
- **Galpão**: Local onde os alimentos chegam, são pesados na balança e ficam até a retirada pelas entidades.
- **Descarte**: Saída de alimento vencido ou impróprio, registrada com peso e motivo.
- **Hortifruti**: Frutas, verduras e legumes doados, sem etiqueta com data de validade.
- **Divisão**: Distribuição dos alimentos do galpão entre as entidades, sugerida de forma proporcional e ajustável antes de fechar.

## Perguntas em aberto

- **PA-01.** Como o sistema deve definir a validade dos hortifruti, que não têm etiqueta com data? (sobre RF-06)
- **PA-02.** Por qual canal o aviso de vencimento de dois dias deve ser enviado: notificação no celular, e-mail ou outro? (sobre RF-07)
- **PA-03.** Em que unidade a divisão sugerida entre as entidades deve ser calculada e apresentada: quilos, caixas ou outra? (sobre RF-11, RF-12)
- **PA-04.** Quem, além de Heloísa, pode ajustar a divisão entre as entidades quando ela estiver de férias? (sobre RF-12)
- **PA-05.** Quem vai montar a lista atualizada das entidades com o número de pessoas atendidas? (sobre RF-10)
- **PA-06.** As entidades vão poder ver o que há no galpão antes de vir retirar?
- **PA-07.** Em quanto tempo os registros feitos sem internet devem chegar ao servidor depois que o sinal voltar? (sobre RNF-02)
- **PA-08.** Quem deve receber o aviso de vencimento de dois dias? (sobre RF-07)
- **PA-09.** O sistema deve registrar as retiradas das entidades no galpão ou apenas verificar o cadastro no momento da retirada? (sobre RN-02, RN-03)
