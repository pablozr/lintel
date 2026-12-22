# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o voluntário fizer uma coleta, o sistema deve registrar o parceiro, a categoria e o número de caixas.

**Critérios de aceite**

- Dado um voluntário no parceiro, quando ele informa parceiro, categoria e número de caixas e salva, então a coleta fica registrada com esses três dados.
- Dado um registro sem parceiro, sem categoria ou sem número de caixas, quando o voluntário tenta salvar, então o sistema não salva e mostra o que falta.

**Origem:** Você, reunião 2026-02-03-1500 `02:35`

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

### RF-02

Quando a carga for pesada na chegada ao galpão, o sistema deve registrar o peso em quilos de cada categoria.

**Critérios de aceite**

- Dada uma carga com hortifruti e pão, quando o voluntário lança 40 kg e 12 kg, então o sistema guarda 40 kg de hortifruti e 12 kg de pão.
- Dada uma coleta ainda não pesada, quando ela é salva só com as caixas, então o sistema aceita o registro sem peso.

**Origem:** Wagner, reunião 2026-02-03-1500 `02:54`

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

### RF-03

O sistema deve exigir um login individual de cada voluntário.

**Critérios de aceite**

- Dada uma pessoa que não entrou com o seu login, quando ela tenta registrar uma coleta, então o sistema pede o login.
- Dados dois voluntários, quando cada um entra no sistema, então cada um usa um login diferente.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-04

O sistema deve mostrar, em cada coleta, o voluntário que a registrou.

**Critérios de aceite**

- Dada uma coleta registrada com o login do Wagner, quando alguém consulta essa coleta, então aparece o nome do Wagner.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-05

Quando um item com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

**Critérios de aceite**

- Dado um item com validade 20/03 na etiqueta, quando o voluntário anota a data na separação, então o item aparece com validade 20/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:27`

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

### RF-06

Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem internet.

**Critérios de aceite**

- Dados 10 registros feitos sem internet, quando o sinal volta, então os 10 são enviados, sem perda e sem repetição.
- Dado um registro feito sem internet, quando o sinal volta, então o voluntário não precisa digitar nada de novo.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-07

Quando faltarem dois dias para um item vencer, o sistema deve emitir um aviso de vencimento.

**Critérios de aceite**

- Dado um item com validade 20/03, quando chega o dia 18/03, então o sistema emite o aviso desse item.
- Dado um item com validade 20/03, quando é dia 17/03, então ainda não há aviso desse item.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:13`

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

### RF-08

Quando o voluntário escolher os alimentos que vão sair para as entidades, o sistema deve indicar primeiro os itens que vencem primeiro.

**Critérios de aceite**

- Dados dois itens com validades 20/03 e 25/03, quando o voluntário abre a lista de itens para a saída, então o de 20/03 aparece antes do de 25/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `04:18`

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

### RF-09

Quando um alimento for descartado, o sistema deve registrar o peso e o motivo do descarte.

**Critérios de aceite**

- Dado um descarte de 8 kg por vencimento, quando o voluntário salva, então o registro guarda 8 kg e o motivo.
- Dado um descarte sem peso ou sem motivo, quando o voluntário tenta salvar, então o sistema não salva e mostra o que falta.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-10

O sistema deve guardar no cadastro de cada entidade o número de pessoas que ela atende.

**Critérios de aceite**

- Dada uma creche que atende 20 crianças, quando o cadastro é salvo com 20 pessoas, então a consulta da creche mostra 20.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-11

Quando uma divisão for iniciada, o sistema deve sugerir para cada entidade uma quantidade proporcional ao número de pessoas que ela atende.

**Critérios de aceite**

- Dados 140 kg para dividir entre uma creche com 20 pessoas e uma casa de acolhida com 120, quando a divisão é iniciada, então o sistema sugere 20 kg para a creche e 120 kg para a casa de acolhida.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-12

Enquanto a divisão não estiver fechada, o sistema deve permitir que a Heloísa ajuste as quantidades sugeridas.

**Critérios de aceite**

- Dada uma sugestão de 20 kg para uma creche, quando a Heloísa muda para 25 kg e fecha a divisão, então a divisão fechada mostra 25 kg para essa creche.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-13

Se o cadastro da entidade estiver vencido, então o sistema deve bloquear a retirada dela até a renovação.

**Critérios de aceite**

- Dada uma entidade com cadastro vencido, quando ela vem retirar, então o sistema bloqueia a retirada e informa que o cadastro venceu.
- Dada uma entidade bloqueada, quando o cadastro é renovado, então a retirada volta a ser liberada.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RF-14

O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

**Critérios de aceite**

- Dado um doador com entregas de 40 kg e 60 kg em março, quando o relatório de março é gerado, então o PDF desse doador mostra 100 kg.
- Dados dois doadores com doações em março, quando os relatórios são gerados, então sai um PDF para cada um, só com os dados dele.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:19`

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

### RF-15

O sistema deve manter um cadastro de parceiros com nome, endereço e dias de coleta.

**Critérios de aceite**

- Dado um parceiro novo cadastrado, quando o voluntário registra uma coleta, então esse parceiro aparece na lista de escolha.

**Origem:** inferido, ver as perguntas em aberto.

### RF-16

Quando uma entidade retirar alimentos, o sistema deve registrar a entidade, a data e a quantidade retirada.

**Critérios de aceite**

- Dada uma retirada de 20 kg por uma creche numa terça-feira, quando ela é registrada, então a consulta mostra a creche, a data e os 20 kg.

**Origem:** inferido, ver as perguntas em aberto.

### RF-17

O sistema deve mostrar o total de quilos descartados em cada mês.

**Critérios de aceite**

- Dados descartes de 8 kg e 12 kg em março, quando a Heloísa consulta março, então o total mostrado é 20 kg.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve permitir, sem internet no galpão, o registro de peso, de validade e de descarte.

**Critérios de aceite**

- Com o celular sem sinal, o voluntário registra um peso, uma validade e um descarte, e os 3 registros ficam guardados no aparelho.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:51`

> Wagner: "Isso, porque se depender do sinal daqui não registra nada."

### RNF-02

O sistema deve funcionar no celular do próprio voluntário para o registro da coleta.

**Critérios de aceite**

- Dado um voluntário com o próprio celular, quando ele registra uma coleta, então conclui todas as etapas no aparelho, sem usar computador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

## Regras de negócio

### RN-01

Quem registra a coleta é o voluntário, não o parceiro.

**Critérios de aceite**

- O sistema não tem portal nem login para supermercados e padarias.

**Origem:** Heloísa, reunião 2026-02-03-1500 `02:45`

> Heloísa: "Melhor. Fica assim então, quem registra é o voluntário na coleta. Esquece o portal."

### RN-02

A retirada pelas entidades acontece só às terças e quintas.

**Critérios de aceite**

- O sistema não oferece opção de marcar retirada em segunda, quarta, sexta, sábado ou domingo.

**Origem:** Heloísa, reunião 2026-02-03-1500 `01:56`

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

### RN-03

A entidade precisa renovar o cadastro todo ano, com a documentação.

**Critérios de aceite**

- Um cadastro que passou de um ano sem renovação aparece como vencido.
- Uma renovação sem a documentação não é concluída.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

## Glossário

- **Parceiro**: Supermercado ou padaria que doa alimentos ao instituto. Também chamado de doador.
- **Entidade**: Creche, asilo ou casa de acolhida cadastrada que recebe os alimentos.
- **Coleta**: Busca das caixas doadas no endereço do parceiro, feita por um voluntário.
- **Categoria**: Tipo de alimento. Na reunião foram citados hortifruti, pão, laticínios e secos.
- **Galpão**: Local do instituto onde a carga é pesada, separada, guardada e retirada.
- **Separação**: Etapa no galpão em que os alimentos que chegaram são organizados e a validade da etiqueta é anotada. Não inclui a escolha do que sai para as entidades.
- **Divisão**: Definição de quanto cada entidade vai receber.
- **Retirada**: Ida da entidade ao galpão para buscar os alimentos.
- **Descarte**: Alimento jogado fora, registrado com peso e motivo.

## Perguntas em aberto

- **PA-01.** Como o sistema deve tratar a validade do hortifruti, que não tem etiqueta e hoje é avaliado no olho? (sobre RF-05, RF-07, RF-08)
- **PA-02.** Quem ajusta a divisão quando a Heloísa estiver de férias? (sobre RF-12)
- **PA-03.** As entidades vão poder ver o que há no galpão antes da retirada? (sobre RN-02)
- **PA-04.** Quem recebe o aviso de vencimento, e por onde (na tela do sistema, WhatsApp, e-mail)? (sobre RF-07)
- **PA-05.** Quando a Kombi traz carga de vários parceiros, a pesagem é feita separada por parceiro? O relatório por doador depende disso. (sobre RF-02, RF-14)
- **PA-06.** A divisão proporcional é calculada sobre o peso total ou sobre o peso de cada categoria? (sobre RF-11)
- **PA-07.** Uma entidade com cadastro vencido entra na sugestão de divisão ou fica de fora até renovar? (sobre RF-11, RF-13)
- **PA-08.** O prazo de um ano conta da última renovação de cada entidade ou há uma data única para todas? Quais documentos são exigidos? (sobre RN-03)
- **PA-09.** O cadastro de parceiros precisa de nome, endereço e dias de coleta, e quem vai mantê-lo atualizado? (sobre RF-15)
- **PA-10.** O sistema deve registrar o que cada entidade retirou de fato, além da divisão fechada? (sobre RF-16)
- **PA-11.** O total de descarte deve ser mostrado por mês? Também precisa ser separado por motivo ou categoria? (sobre RF-17)
- **PA-12.** Quando a validade é anotada e já faltam menos de dois dias para vencer, o sistema deve avisar na hora? (sobre RF-07)
- **PA-13.** O relatório por doador deve sair sozinho todo mês ou só quando alguém pedir? (sobre RF-14)
- **PA-14.** Além de peso, validade e descarte, o que mais precisa funcionar sem internet no galpão? Por exemplo, o registro da retirada e o bloqueio por cadastro vencido. (sobre RNF-01, RF-13, RF-16)
