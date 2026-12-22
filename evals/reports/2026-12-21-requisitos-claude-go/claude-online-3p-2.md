# Requisitos de Sistema do Instituto Mesa Farta

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o voluntário registrar uma coleta, o sistema deve gravar o parceiro, a categoria e a quantidade de caixas.

**Critérios de aceite**

- Dado um voluntário no parceiro, quando ele registra 5 caixas de pão, então a coleta fica gravada com o parceiro, a categoria "pão" e 5 caixas.
- Dado um registro sem parceiro, sem categoria ou sem quantidade de caixas, quando o voluntário tenta gravar, então o sistema mostra o campo que falta e não grava.

**Origem:** Você, reunião 2026-02-03-1500 `02:35`

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

### RF-02

Quando a doação for pesada na chegada ao galpão, o sistema deve gravar o peso por categoria.

**Critérios de aceite**

- Dada uma chegada com hortifruti e pão, quando o voluntário lança 40 kg e 12 kg, então cada categoria fica gravada com o seu peso.
- Dada uma coleta que ainda não chegou ao galpão, quando o voluntário registra as caixas, então o sistema grava sem exigir o peso.

**Origem:** Wagner, reunião 2026-02-03-1500 `02:54`

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

### RF-03

O sistema deve identificar cada voluntário por um login individual.

**Critérios de aceite**

- Dados dois voluntários cadastrados, quando cada um entra no sistema, então cada um usa um login diferente.
- Dada uma pessoa que não entrou com o seu login, quando ela tenta registrar uma coleta, então o sistema recusa o registro.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-04

Quando uma coleta for registrada, o sistema deve gravar qual voluntário fez o registro.

**Critérios de aceite**

- Dada uma coleta registrada com o login do Wagner, quando a Heloísa consulta essa coleta, então o nome do Wagner aparece como quem registrou.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-05

Quando o voluntário separar um produto com etiqueta no galpão, o sistema deve gravar a data de validade informada.

**Critérios de aceite**

- Dado um laticínio com validade 12/03 na etiqueta, quando o voluntário anota a data na separação, então o produto fica gravado com validade 12/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:27`

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

### RF-06

Enquanto o celular estiver sem internet, o sistema deve aceitar os registros feitos no galpão.

**Critérios de aceite**

- Dado um celular em modo avião, quando o voluntário lança um peso, uma validade e um descarte, então os três ficam gravados no aparelho.
- Dados registros gravados sem internet, quando o voluntário fecha e abre o sistema ainda sem sinal, então os registros continuam lá.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-07

Quando a internet voltar, o sistema deve enviar todos os registros feitos sem sinal.

**Critérios de aceite**

- Dados 10 registros feitos sem internet, quando o sinal volta, então os 10 são enviados, uma vez cada, sem o voluntário digitar nada de novo.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-08

Quando faltarem dois dias para um produto vencer, o sistema deve emitir um aviso de vencimento.

**Critérios de aceite**

- Dado um produto no galpão com validade 12/03, quando chega o dia 10/03, então o sistema emite o aviso desse produto.
- Dado o mesmo produto, quando é dia 09/03, então o sistema ainda não emite o aviso.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:13`

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

### RF-09

Quando um produto for descartado, o sistema deve gravar o peso e o motivo do descarte.

**Critérios de aceite**

- Dado um descarte de 8 kg por vencimento, quando o voluntário registra, então o descarte fica gravado com 8 kg e o motivo.
- Dado um descarte sem peso ou sem motivo, quando o voluntário tenta gravar, então o sistema mostra o campo que falta e não grava.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-10

O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende.

**Critérios de aceite**

- Dada uma creche que atende 20 crianças, quando o cadastro é gravado, então o número 20 aparece no cadastro dela.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-11

Quando a divisão entre as entidades for iniciada, o sistema deve sugerir quantidades proporcionais ao número de pessoas atendidas.

**Critérios de aceite**

- Dadas só duas entidades, uma com 20 e outra com 120 pessoas, quando há 140 kg para dividir, então o sistema sugere 20 kg para a primeira e 120 kg para a segunda.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-12

Enquanto a divisão não estiver fechada, o sistema deve permitir que a Heloísa ajuste as quantidades sugeridas.

**Critérios de aceite**

- Dada uma sugestão de 20 kg para uma entidade, quando a Heloísa muda para 25 kg e fecha a divisão, então fica gravado 25 kg.

**Origem:** Você, reunião 2026-02-03-1500 `05:29`

> Você: "A sugestão é proporcional e você ajusta antes de fechar."

### RF-13

Se o cadastro da entidade estiver vencido, então o sistema deve bloquear a retirada.

**Critérios de aceite**

- Dada uma entidade com cadastro vencido ontem, quando ela vem retirar, então o sistema recusa a retirada e mostra que o cadastro venceu.
- Dada a mesma entidade, quando o cadastro é renovado, então o sistema libera a retirada.

**Origem:** Você, reunião 2026-02-03-1500 `05:54`

> Você: "Bloqueia a retirada com o cadastro vencido."

### RF-14

O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

**Critérios de aceite**

- Dado um supermercado com doações de 40 kg e 60 kg em março, quando o relatório de março é gerado, então o PDF dele mostra 100 kg.
- Dados dois doadores no mês, quando os relatórios são gerados, então sai um PDF para cada um, só com os quilos daquele doador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:19`

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

### RF-15

Quando uma entidade retirar a doação, o sistema deve gravar a entidade, a data e o peso retirado por categoria.

**Critérios de aceite**

- Dada uma entidade que leva 10 kg de pão, quando a retirada é gravada, então ficam registrados a entidade, a data e os 10 kg de pão.

**Origem:** inferido, ver as perguntas em aberto.

### RF-16

O sistema deve manter um cadastro de parceiros com nome, endereço e dias de coleta.

**Critérios de aceite**

- Dados os 18 parceiros cadastrados, quando o voluntário registra uma coleta, então ele escolhe o parceiro numa lista com os 18 nomes.

**Origem:** inferido, ver as perguntas em aberto.

### RF-17

Quando a Heloísa consultar a perda de um mês, o sistema deve mostrar o total de quilos descartados.

**Critérios de aceite**

- Dados descartes de 8 kg e 5 kg no mesmo mês, quando a Heloísa consulta a perda desse mês, então o total é 13 kg.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-18

O sistema deve calcular o saldo de cada categoria no galpão, somando as entradas e subtraindo as retiradas e os descartes.

**Critérios de aceite**

- Dados 40 kg de pão que entraram, 10 kg retirados e 5 kg descartados, quando o saldo é consultado, então o sistema mostra 25 kg de pão.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O registro da coleta deve funcionar no celular do próprio voluntário.

**Critérios de aceite**

- Um voluntário faz o registro completo de uma coleta (parceiro, categoria e caixas) no próprio celular, sem usar computador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

## Regras de negócio

### RN-01

A retirada pelas entidades acontece só às terças e quintas.

**Critérios de aceite**

- O sistema não oferece marcação de retirada em dia que não seja terça ou quinta.

**Origem:** Heloísa, reunião 2026-02-03-1500 `01:56`

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

### RN-02

Na separação, sai primeiro o que vence primeiro.

**Critérios de aceite**

- Dados dois laticínios no galpão, com validades 10/03 e 15/03, quando o voluntário faz a separação, então o sistema mostra primeiro o de 10/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `04:18`

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

### RN-03

A entidade renova o cadastro todo ano, com a documentação.

**Critérios de aceite**

- Um cadastro que passa de um ano sem renovação aparece como vencido.
- Um cadastro só volta a ficar em dia depois que a entrega da documentação é registrada.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RN-04

As doações são classificadas em hortifruti, pão, laticínio e secos.

**Critérios de aceite**

- Ao registrar uma coleta ou um peso, as categorias oferecidas são hortifruti, pão, laticínio e secos.

**Origem:** inferido, ver as perguntas em aberto.

## Glossário

- **Parceiro**: Supermercado ou padaria que doa alimentos ao instituto. Também chamado de doador. Hoje são 18.
- **Entidade**: Creche, asilo ou casa de acolhida cadastrada que retira alimentos no galpão. Hoje são 35.
- **Voluntário**: Pessoa que faz as coletas ou trabalha no galpão, como o Wagner.
- **Coleta**: Busca da doação no parceiro, com registro das caixas no celular.
- **Galpão**: Local onde a doação é pesada, separada, guardada e retirada pelas entidades.
- **Categoria**: Tipo de alimento doado, como hortifruti, pão, laticínio ou secos.
- **Secos**: Alimentos como arroz, macarrão e enlatados.
- **Separação**: Momento em que o voluntário organiza os produtos no galpão e anota a validade.
- **Divisão**: Quantidade de alimento definida para cada entidade.
- **Retirada**: Vinda da entidade ao galpão para buscar a sua parte da doação.
- **Descarte**: Alimento jogado fora, registrado com peso e motivo.

## Perguntas em aberto

- **PA-01.** Hortifruti não tem etiqueta e hoje é avaliado no olho. Como o sistema deve tratar a validade dele, no aviso e na ordem de saída? (sobre RF-05, RF-08, RN-02)
- **PA-02.** Quem pode ajustar a divisão quando a Heloísa estiver de férias? (sobre RF-12)
- **PA-03.** As entidades vão poder ver o que há no galpão antes de vir retirar? (sobre RN-01)
- **PA-04.** O relatório precisa dos quilos de cada doador, mas a pesagem combinada é por categoria. Se a Kombi trouxer doações de vários parceiros, o peso será lançado separado por parceiro? (sobre RF-02, RF-14)
- **PA-05.** Quem recebe o aviso de vencimento, e por onde (dentro do sistema, WhatsApp, e-mail)? (sobre RF-08)
- **PA-06.** O sistema deve registrar o que cada entidade retirou e mostrar o saldo do galpão por categoria? Isso não foi dito na reunião. Para o saldo fechar, o descarte também precisaria informar a categoria; pode ser assim? (sobre RF-15, RF-18, RF-09)
- **PA-07.** O sistema deve ter um cadastro de parceiros com endereço e dias de coleta, ou basta o nome para escolher na coleta? Quem mantém esse cadastro? (sobre RF-16)
- **PA-08.** A divisão proporcional é feita sobre o peso total ou separada por categoria? Todas as 35 entidades entram em toda divisão, ou só as que vêm naquele dia? (sobre RF-11)
- **PA-09.** O prazo de um ano do cadastro conta da última renovação de cada entidade ou há uma data única para todas? Quais documentos são exigidos, e o sistema precisa guardar cópia deles? (sobre RN-03, RF-13)
- **PA-10.** As categorias são só hortifruti, pão, laticínio e secos, ou falta alguma? (sobre RN-04)
- **PA-11.** Quem vai montar a lista atualizada das entidades, com o número de pessoas que cada uma atende, e até quando? (sobre RF-10, RF-11)
- **PA-12.** Os voluntários usam celular Android, iPhone ou os dois? (sobre RNF-01)
- **PA-13.** As retiradas de terça e quinta serão marcadas no sistema, ou a entidade só aparece no dia, sem marcar? (sobre RN-01)
- **PA-14.** O relatório mensal dos doadores deve sair sozinho na virada do mês ou quando alguém pedir? (sobre RF-14)
- **PA-15.** Se o produto já chegar com menos de dois dias para vencer, o sistema deve avisar na hora em que a validade for anotada? (sobre RF-08)
- **PA-16.** Na separação, a validade é anotada por caixa, por produto ou por grupo de produtos com a mesma data? O peso de cada um também precisa ser anotado? (sobre RF-05, RF-08, RN-02)
