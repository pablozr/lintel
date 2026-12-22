# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o voluntário fizer uma coleta, o sistema deve registrar o parceiro, a categoria e o número de caixas.

**Critérios de aceite**

- Dado um voluntário no parceiro, quando ele informa parceiro, categoria e número de caixas e salva, então a coleta fica gravada com esses três dados.
- Dado um registro sem parceiro, sem categoria ou sem número de caixas, quando o voluntário tenta salvar, então o sistema não grava e mostra o campo que falta.

**Origem:** Você, reunião 2026-02-03-1500 `02:35`

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

### RF-02

Quando a doação for pesada na chegada ao galpão, o sistema deve registrar o peso por categoria.

**Critérios de aceite**

- Dada uma doação com hortifruti e pão, quando o voluntário lança os pesos no galpão, então o sistema grava um peso em quilos para cada uma das duas categorias.
- Dada uma coleta que ainda não chegou ao galpão, quando o voluntário a salva só com o número de caixas, então o sistema aceita o registro sem o peso.

**Origem:** Wagner, reunião 2026-02-03-1500 `02:54`

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

### RF-03

O sistema deve exigir o login individual do voluntário para registrar uma coleta.

**Critérios de aceite**

- Dada uma pessoa que não entrou com o seu login, quando ela tenta registrar uma coleta, então o sistema pede o login e não grava a coleta.
- Dados dois voluntários que fazem coleta, quando os dois são cadastrados, então cada um tem um login diferente.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-04

O sistema deve mostrar, em cada coleta, o voluntário que a registrou.

**Critérios de aceite**

- Dada uma coleta registrada com o login do Wagner, quando a Heloísa consulta essa coleta, então ela vê o nome do Wagner.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-05

Quando um item com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele.

**Critérios de aceite**

- Dado um item com validade 10/03 na etiqueta, quando o voluntário anota a data na separação, então o item aparece no sistema com validade 10/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:27`

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

### RF-06

Enquanto o celular estiver sem internet no galpão, o sistema deve aceitar novos registros e guardá-los no aparelho.

**Critérios de aceite**

- Dado um celular em modo avião, quando o voluntário lança um peso, uma validade ou um descarte, então o sistema confirma que o registro foi guardado.
- Dado um registro guardado sem internet, quando o voluntário fecha e abre o sistema ainda sem sinal, então o registro continua lá.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-07

Quando o sinal de internet voltar, o sistema deve enviar todos os registros guardados no celular.

**Critérios de aceite**

- Dados 10 registros feitos sem internet, quando o sinal volta, então os 10 são enviados, uma única vez cada, sem o voluntário digitar nada de novo.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-08

Quando faltarem dois dias para um item vencer, o sistema deve avisar que ele está perto de vencer.

**Critérios de aceite**

- Dado um item no galpão com validade 10/03, quando chega o dia 08/03, então o sistema emite o aviso desse item.
- Dado um item no galpão com validade 10/03, quando é dia 07/03, então ainda não há aviso desse item.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:13`

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

### RF-09

Quando um item for descartado, o sistema deve registrar o peso e o motivo do descarte.

**Critérios de aceite**

- Dado um descarte de 12 kg por vencimento, quando o voluntário salva, então o descarte fica gravado com 12 kg e o motivo.
- Dado um descarte sem peso ou sem motivo, quando o voluntário tenta salvar, então o sistema não grava e mostra o campo que falta.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-10

O sistema deve registrar, no cadastro de cada entidade, o número de pessoas que ela atende.

**Critérios de aceite**

- Dada uma creche que atende 20 crianças, quando o cadastro é salvo com esse número, então a consulta da entidade mostra 20 pessoas.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:08`

> Heloísa: "Hoje eu divido igual pra todo mundo. Mas não é justo, tem creche com vinte crianças e casa de acolhida com cento e vinte pessoas."

### RF-11

Quando uma divisão for iniciada, o sistema deve sugerir a quantidade de cada entidade em proporção ao número de pessoas que ela atende.

**Critérios de aceite**

- Dados 140 kg para dividir entre uma creche com 20 pessoas e uma casa de acolhida com 120, quando o sistema sugere a divisão, então a creche fica com 20 kg e a casa de acolhida com 120 kg.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:08`

> Heloísa: "Hoje eu divido igual pra todo mundo. Mas não é justo, tem creche com vinte crianças e casa de acolhida com cento e vinte pessoas."

### RF-12

Enquanto a divisão não estiver fechada, o sistema deve permitir que a Heloísa ajuste a quantidade de cada entidade.

**Critérios de aceite**

- Dada uma sugestão de 20 kg para uma creche, quando a Heloísa muda para 25 kg e fecha a divisão, então a divisão fechada mostra 25 kg para a creche.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:08`

> Heloísa: "Hoje eu divido igual pra todo mundo. Mas não é justo, tem creche com vinte crianças e casa de acolhida com cento e vinte pessoas."

### RF-13

Se a entidade estiver com o cadastro vencido, então o sistema deve bloquear a retirada.

**Critérios de aceite**

- Dada uma entidade com o cadastro vencido ontem, quando alguém tenta registrar a retirada dela, então o sistema recusa e informa que o cadastro venceu.
- Dada uma entidade bloqueada, quando o cadastro dela é renovado, então o sistema volta a aceitar a retirada.

**Origem:** Você, reunião 2026-02-03-1500 `05:54`

> Você: "Bloqueia a retirada com o cadastro vencido."

### RF-14

O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

**Critérios de aceite**

- Dado um doador com pesos de 100 kg e 50 kg lançados em março, quando o relatório de março é gerado, então o PDF desse doador mostra 150 kg.
- Dados dois doadores com doações em março, quando os relatórios de março são gerados, então saem dois PDFs, cada um só com os quilos do seu doador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:19`

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

### RF-15

O sistema deve manter um cadastro dos parceiros com nome, endereço e dias de coleta.

**Critérios de aceite**

- Dado um parceiro cadastrado, quando o voluntário registra uma coleta, então esse parceiro aparece na lista para escolher.
- Dado um parceiro salvo com nome, endereço e dias de coleta, quando o cadastro dele é consultado, então os três dados aparecem como foram salvos.

**Origem:** inferido, ver as perguntas em aberto.

### RF-16

Quando uma entidade retirar alimentos, o sistema deve registrar a entidade, a data e o peso retirado por categoria.

**Critérios de aceite**

- Dada uma retirada de 20 kg de hortifruti por uma creche, quando ela é registrada, então a consulta mostra a creche, a data e os 20 kg de hortifruti.

**Origem:** inferido, ver as perguntas em aberto.

### RF-17

O sistema deve mostrar o total de quilos descartados.

**Critérios de aceite**

- Dados dois descartes registrados, um de 12 kg e outro de 8 kg, quando a Heloísa consulta o total que inclui os dois, então ela vê 20 kg.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

## Requisitos não funcionais

### RNF-01

O registro da coleta deve funcionar por inteiro no celular do próprio voluntário.

**Critérios de aceite**

- Um voluntário completa o registro de uma coleta, do login até salvar, usando só o próprio celular, sem nenhum passo no computador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

## Regras de negócio

### RN-01

A retirada pelas entidades acontece só às terças e quintas.

**Critérios de aceite**

- Dada uma data de retirada informada no sistema, quando ela cai numa quarta-feira, então o sistema não aceita a data.
- Dada uma data de retirada informada no sistema, quando ela cai numa terça ou numa quinta, então o sistema aceita a data.

**Origem:** Heloísa, reunião 2026-02-03-1500 `01:56`

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

### RN-02

Na separação, sai primeiro o item que vence primeiro.

**Critérios de aceite**

- Dados dois itens da mesma categoria, um com validade 10/03 e outro 15/03, quando o voluntário faz a separação, então o sistema indica primeiro o de 10/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `04:18`

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

### RN-03

A entidade precisa renovar o cadastro todo ano, com a documentação.

**Critérios de aceite**

- Dado um cadastro renovado em 10/03/2026, quando passa um ano sem nova renovação, então o cadastro fica vencido.
- Dada uma renovação sem a documentação entregue, quando alguém tenta concluí-la, então o cadastro não é renovado.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:38`

> Heloísa: "Hum... hoje sou eu. Mas quando eu tô de férias... não sei. Deixa eu pensar nisso."

## Glossário

- **Parceiro**: Supermercado ou padaria onde o instituto busca doações. Hoje são 18. É o mesmo que doador.
- **Entidade**: Instituição cadastrada que retira alimentos no galpão, como creche, asilo ou casa de acolhida. Hoje são 35.
- **Voluntário**: Pessoa que faz a coleta nos parceiros ou trabalha no galpão.
- **Categoria**: Tipo de alimento doado. Na reunião foram citados hortifruti, pão, laticínio e secos.
- **Coleta**: Busca das caixas de doação no parceiro.
- **Separação**: Etapa no galpão em que os itens recebidos são organizados e a validade da etiqueta é anotada.
- **Divisão**: Definição de quanto cada entidade vai receber.
- **Retirada**: Momento em que a entidade busca os alimentos no galpão.
- **Descarte**: Alimento que foi para o lixo, com peso e motivo.

## Perguntas em aberto

- **PA-01.** Hortifruti não tem etiqueta e hoje é avaliado no olho. Como o sistema deve tratar a validade dele? (sobre RF-05, RF-08, RN-02)
- **PA-02.** Quem ajusta a divisão quando a Heloísa estiver de férias? (sobre RF-12)
- **PA-03.** As entidades vão poder ver o que há no galpão antes de vir retirar? (sobre RN-01)
- **PA-04.** Quem recebe o aviso de vencimento, e por onde (na tela do sistema, por WhatsApp, por e-mail)? (sobre RF-08)
- **PA-05.** Um item que vence no domingo ou na segunda é avisado na sexta ou no sábado, e a próxima retirada é só na terça. O que fazer com esses itens? (sobre RF-08, RN-01)
- **PA-06.** Quando a Kombi traz caixas de vários parceiros, a pesagem é feita separada por parceiro? Sem isso, o relatório não tem como mostrar os quilos de cada doador. (sobre RF-02, RF-14)
- **PA-07.** A divisão proporcional é feita em cada categoria ou só no peso total? (sobre RF-11)
- **PA-08.** O motivo do descarte é escolhido numa lista ou escrito livremente? Se for lista, quais são os motivos? (sobre RF-09)
- **PA-09.** Quais documentos a entidade entrega na renovação, e o prazo de um ano conta da última renovação ou vence numa data igual para todas? (sobre RN-03)
- **PA-10.** Quem vai montar a lista atualizada das entidades com o número de pessoas que cada uma atende, e até quando? (sobre RF-10)
- **PA-11.** O sistema deve ter um cadastro de parceiros com endereço e dias de coleta? Quem o mantém atualizado? (sobre RF-15)
- **PA-12.** O sistema deve registrar o que cada entidade retirou? Quem faz esse registro no galpão? (sobre RF-16)
- **PA-13.** Quais celulares os voluntários usam (Android, iPhone, modelos mais antigos)? (sobre RNF-01)
- **PA-14.** As retiradas vão ser marcadas com antecedência no sistema, ou o sistema só registra a retirada no dia em que ela acontece? (sobre RN-01, RF-16)
- **PA-15.** O total de quilos descartados deve ser visto por qual período (semana, mês, ano)? (sobre RF-17)
