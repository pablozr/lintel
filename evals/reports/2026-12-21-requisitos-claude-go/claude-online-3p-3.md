# Requisitos de Instituto Mesa Farta

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o voluntário registrar uma coleta, o sistema deve gravar o parceiro, a categoria e a quantidade de caixas.

**Critérios de aceite**

- Dado um voluntário no parceiro, quando ele registra 5 caixas de hortifruti, então a coleta fica gravada com esse parceiro, a categoria hortifruti e 5 caixas.
- Dada uma coleta sem parceiro, sem categoria ou sem quantidade de caixas, quando o voluntário tenta gravar, então o sistema mostra qual campo falta e não grava.

**Origem:** Você, reunião 2026-02-03-1500 `02:35`

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

### RF-02

Quando a doação for pesada na chegada ao galpão, o sistema deve registrar o peso em quilos de cada categoria.

**Critérios de aceite**

- Dada uma chegada com hortifruti e pão, quando o voluntário lança 80 kg e 12 kg, então o sistema mostra 80 kg em hortifruti e 12 kg em pão.
- Dada uma coleta que ainda não foi pesada, quando o voluntário grava as caixas, então o sistema aceita o registro sem pedir o peso.

**Origem:** Wagner, reunião 2026-02-03-1500 `02:54`

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

### RF-03

O sistema deve exigir que cada voluntário entre com o seu próprio login.

**Critérios de aceite**

- Dada uma pessoa que não entrou com login, quando ela tenta registrar uma coleta, então o sistema pede o login e não grava.
- Dados dois voluntários cadastrados, quando se consultam os logins, então cada um tem um login diferente.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-04

O sistema deve mostrar, em cada coleta, o nome do voluntário que a registrou.

**Critérios de aceite**

- Dada uma coleta registrada com o login do Wagner, quando a Heloísa abre essa coleta, então aparece o nome do Wagner.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-05

Quando um produto com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

**Critérios de aceite**

- Dado um laticínio com validade 12/02/2026 na etiqueta, quando o voluntário anota a data na separação, então o produto aparece no sistema com validade 12/02/2026.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:27`

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

### RF-06

Enquanto o celular estiver sem internet no galpão, o sistema deve guardar no próprio celular os registros feitos.

**Critérios de aceite**

- Dado um celular sem internet, quando o voluntário lança um peso e uma validade, então os dois registros são aceitos e continuam visíveis no celular.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-07

Quando o sinal de internet voltar, o sistema deve enviar todos os registros guardados no celular.

**Critérios de aceite**

- Dados 10 registros feitos sem internet, quando o sinal volta, então os 10 aparecem no sistema, sem faltar nem repetir, sem o voluntário digitar nada de novo.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-08

Quando faltarem dois dias para o vencimento de um produto, o sistema deve emitir um aviso de vencimento.

**Critérios de aceite**

- Dado um produto no galpão com validade 12/02/2026, quando chega o dia 10/02/2026, então o sistema emite o aviso desse produto.
- Dado o mesmo produto, quando é dia 09/02/2026, então o sistema ainda não emite o aviso.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:13`

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

### RF-09

Quando um produto for descartado, o sistema deve registrar o peso e o motivo do descarte.

**Critérios de aceite**

- Dado um descarte de 8 kg por vencimento, quando ele é gravado, então aparece com 8 kg e o motivo "vencido".
- Dado um descarte sem peso ou sem motivo, quando alguém tenta gravar, então o sistema mostra qual campo falta e não grava.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-10

O sistema deve guardar, no cadastro de cada entidade, a quantidade de pessoas que ela atende.

**Critérios de aceite**

- Dada uma creche que atende 20 crianças, quando o cadastro dela é gravado com esse número, então o cadastro mostra 20 pessoas atendidas.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-11

Quando a divisão da comida for preparada, o sistema deve sugerir para cada entidade uma quantidade proporcional às pessoas que ela atende.

**Critérios de aceite**

- Dados 140 kg de uma mesma categoria para dividir só entre uma creche com 20 pessoas e uma casa de acolhida com 120, quando a divisão é preparada, então o sistema sugere 20 kg para a creche e 120 kg para a casa de acolhida.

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

- Dada uma entidade com cadastro vencido, quando alguém tenta liberar a retirada dela, então o sistema recusa e informa que o cadastro venceu.
- Dada a mesma entidade, quando o cadastro é renovado, então o sistema volta a permitir a retirada.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RF-14

O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

**Critérios de aceite**

- Dado um supermercado com doações de 100 kg e 50 kg em janeiro, quando o relatório de janeiro é gerado, então o PDF dele mostra 150 kg.
- Dados dois doadores com doações no mês, quando os relatórios são gerados, então saem dois PDFs, cada um só com os quilos daquele doador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:19`

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

### RF-15

Quando uma entidade retirar comida, o sistema deve registrar a entidade, a data, as categorias e o peso retirado.

**Critérios de aceite**

- Dada uma entidade que retira 20 kg de hortifruti, quando a retirada é gravada, então o registro mostra a entidade, a data, a categoria hortifruti e 20 kg.

**Origem:** inferido, ver as perguntas em aberto.

### RF-16

O sistema deve manter um cadastro de parceiros com nome, endereço e dias de coleta.

**Critérios de aceite**

- Dados os 18 parceiros cadastrados, quando o voluntário registra uma coleta, então ele escolhe o parceiro numa lista com os 18.

**Origem:** inferido, ver as perguntas em aberto.

### RF-17

O sistema deve mostrar quantos quilos de comida há no galpão.

**Critérios de aceite**

- Dados 100 kg que entraram, 20 kg retirados e 10 kg descartados, quando alguém consulta o saldo, então o sistema mostra 70 kg.

**Origem:** inferido, ver as perguntas em aberto.

### RF-18

O sistema deve mostrar o total de quilos descartados.

**Critérios de aceite**

- Dados dois descartes registrados, de 8 kg e de 5 kg, quando a Heloísa consulta o total, então o sistema mostra 13 kg.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

## Requisitos não funcionais

### RNF-01

O registro da coleta deve funcionar no próprio celular de cada voluntário.

**Critérios de aceite**

- Cada voluntário que faz coleta registra uma coleta completa no próprio celular, sem usar computador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

## Regras de negócio

### RN-01

A retirada pelas entidades acontece só às terças e quintas.

**Critérios de aceite**

- O sistema não oferece nenhuma forma de marcar retirada em dia que não seja terça ou quinta-feira.

**Origem:** Heloísa, reunião 2026-02-03-1500 `01:56`

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

### RN-02

Na separação, sai primeiro o produto que vence primeiro.

**Critérios de aceite**

- Dados dois produtos com validades 10/02/2026 e 15/02/2026, quando o voluntário faz a separação, então o sistema indica primeiro o produto que vence em 10/02/2026.

**Origem:** Wagner, reunião 2026-02-03-1500 `04:18`

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

### RN-03

A entidade precisa renovar o cadastro todo ano, com a documentação.

**Critérios de aceite**

- Dada uma entidade que não renovou o cadastro dentro do prazo de um ano, quando o prazo termina, então o cadastro aparece como vencido.
- Dada uma renovação sem a documentação, quando alguém tenta concluir, então o cadastro não é renovado.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

## Glossário

- **Parceiro**: Supermercado ou padaria que doa comida ao instituto. Também chamado de doador. Hoje são 18.
- **Entidade**: Creche, asilo ou casa de acolhida cadastrada que retira comida no galpão. Hoje são 35.
- **Voluntário**: Pessoa que faz a coleta nos parceiros ou trabalha no galpão.
- **Coleta**: Busca da doação no parceiro, registrada em caixas por categoria.
- **Categoria**: Tipo de comida doada. Na reunião foram citados hortifruti, pão, laticínio e secos (arroz, macarrão, enlatado).
- **Produto**: Comida doada que é separada no galpão e pode ter validade na etiqueta. O que se anota de cada produto está em aberto na PA-14.
- **Galpão**: Lugar onde a doação é pesada, separada, guardada e retirada pelas entidades.
- **Separação**: Trabalho no galpão em que se anota a validade dos produtos e se escolhe o que sai primeiro.
- **Divisão**: Quantidade de comida definida para cada entidade.
- **Retirada**: Ida da entidade ao galpão, na terça ou na quinta, para buscar a comida.
- **Descarte**: Comida jogada fora, registrada com peso e motivo.

## Perguntas em aberto

- **PA-01.** Como o sistema deve tratar a validade do hortifruti, que não tem etiqueta e hoje é avaliado no olho? (sobre RF-05, RF-08, RN-02)
- **PA-02.** Quem, além da Heloísa, pode ajustar a divisão, por exemplo nas férias dela? (sobre RF-12)
- **PA-03.** As entidades vão poder ver o que há no galpão antes de vir retirar? (sobre RN-01)
- **PA-04.** Quem recebe o aviso de vencimento e por onde (na tela do sistema, no WhatsApp, por e-mail)? (sobre RF-08)
- **PA-05.** O aviso de dois dias nem sempre alcança uma retirada. O que vence no domingo gera aviso na sexta, e a próxima retirada é só na terça. O que fazer nesses casos? (sobre RF-08, RN-01)
- **PA-06.** No galpão, a pesagem é separada por parceiro? Se a Kombi traz doações de vários parceiros e o peso é só por categoria, não dá para saber quantos quilos cada um doou. (sobre RF-02, RF-14)
- **PA-07.** O sistema deve registrar o que cada entidade retirou? Ninguém pediu isso na reunião, mas sem esse registro o sistema não sabe o que ainda está no galpão. (sobre RF-15)
- **PA-08.** O endereço e os dias de coleta dos parceiros devem ficar no sistema, ou basta o nome para registrar a coleta? (sobre RF-16)
- **PA-09.** Quais documentos a entidade entrega na renovação, e o sistema guarda uma cópia ou só marca que foram entregues? (sobre RN-03)
- **PA-10.** O prazo de um ano conta da última renovação de cada entidade ou há uma data única para todas? (sobre RN-03, RF-13)
- **PA-11.** Quem vai montar a lista atualizada das entidades com o número de pessoas atendidas, e até quando? (sobre RF-10, RF-11)
- **PA-12.** O registro da coleta no parceiro também precisa funcionar sem internet? Na reunião só se falou do sinal no galpão. (sobre RF-01, RF-06)
- **PA-13.** Quais celulares os voluntários usam (Android, iPhone, modelos antigos)? (sobre RNF-01)
- **PA-14.** Na separação, o que se anota junto com a validade (nome do produto, categoria, caixas, quilos)? Sem a quantidade, o aviso não diz quanto está vencendo. (sobre RF-05, RF-08, RN-02)
- **PA-15.** A divisão proporcional é feita em cada categoria ou sobre o peso total? Pelo total, uma entidade pode receber só pão e outra só hortifruti. (sobre RF-11)
- **PA-16.** Quem entra na divisão, as 35 entidades ou só as que vêm retirar naquele dia? E quem está com o cadastro vencido fica de fora da conta? (sobre RF-11, RF-13)
- **PA-17.** A retirada é marcada no sistema, e por quem, ou a entidade só aparece no galpão na terça ou na quinta? (sobre RN-01)
- **PA-18.** O sistema deve mostrar quanto há no galpão, somando o que entrou e descontando retiradas e descartes? Se sim, basta o total ou precisa ser por categoria? (sobre RF-17, RF-15, RF-09)
- **PA-19.** O total descartado deve ser visto por qual período (semana, mês, ano), e separado por motivo? (sobre RF-18)
