# Requisitos de Sistema de doações do Instituto Mesa Farta

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o voluntário fizer uma coleta, o sistema deve registrar pelo celular o parceiro, a categoria e o número de caixas.

**Critérios de aceite**

- Dado um voluntário no parceiro, quando ele informa parceiro, categoria e número de caixas e salva, então a coleta aparece registrada com esses três dados.
- Dado um registro sem parceiro, sem categoria ou sem número de caixas, quando o voluntário tenta salvar, então o sistema não salva e mostra o que falta.
- O registro da coleta não pede o peso.

**Origem:** Você, reunião 2026-02-03-1500 `02:35`

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

### RF-02

Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso por categoria.

**Critérios de aceite**

- Dada uma chegada com hortifruti e pão, quando o voluntário lança 40 kg de hortifruti e 10 kg de pão, então o sistema guarda os dois pesos separados.

**Origem:** Wagner, reunião 2026-02-03-1500 `02:54`

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

### RF-03

O sistema deve identificar cada voluntário por um login próprio.

**Critérios de aceite**

- Dados dois voluntários, quando cada um entra no sistema, então cada um usa um login diferente.
- Dada uma pessoa que não entrou com login, quando ela tenta registrar uma coleta, então o sistema não aceita.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-04

O sistema deve mostrar, em cada coleta, o voluntário que a registrou.

**Critérios de aceite**

- Dada uma coleta registrada com o login do Wagner, quando Heloísa abre essa coleta, então ela vê o nome do Wagner.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-05

Quando o voluntário separar no galpão um item com etiqueta, o sistema deve registrar a data de validade desse item.

**Critérios de aceite**

- Dado um item com validade 12/03 na etiqueta, quando o voluntário informa essa data na separação, então o item aparece com validade 12/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:27`

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

### RF-06

Enquanto o celular estiver sem internet, o sistema deve aceitar os registros feitos no galpão e guardá-los no aparelho.

**Critérios de aceite**

- Dado um celular em modo avião, quando o voluntário registra um peso, uma validade ou um descarte, então o sistema salva e mostra o registro como pendente de envio.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-07

Quando a internet voltar, o sistema deve enviar os registros guardados no celular.

**Critérios de aceite**

- Dados 5 registros feitos sem internet, quando o sinal volta, então os 5 são enviados sem o voluntário digitar nada de novo.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-08

Quando faltarem dois dias para a validade de um item no galpão, o sistema deve emitir um aviso de vencimento.

**Critérios de aceite**

- Dado um item com validade 12/03 no galpão, quando chega o dia 10/03, então o sistema emite o aviso desse item.
- Dado o mesmo item, quando é dia 09/03, então ainda não há aviso.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:13`

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

### RF-09

Quando o voluntário fizer a separação para entrega, o sistema deve indicar primeiro os itens que vencem primeiro.

**Critérios de aceite**

- Dados dois itens da mesma categoria com validades 12/03 e 15/03, quando o voluntário abre a separação, então o item de 12/03 aparece antes do de 15/03.

**Origem:** Wagner, reunião 2026-02-03-1500 `04:18`

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

### RF-10

Quando um item for descartado, o sistema deve registrar o peso e o motivo do descarte.

**Critérios de aceite**

- Dado um descarte de 8 kg por vencimento, quando o voluntário salva, então o descarte aparece com 8 kg e o motivo "vencido".
- Dado um descarte sem peso ou sem motivo, quando o voluntário tenta salvar, então o sistema não salva e mostra o que falta.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-11

O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende.

**Critérios de aceite**

- Dada uma creche que atende 20 crianças, quando o cadastro é salvo com 20 pessoas, então o cadastro da creche mostra 20 pessoas atendidas.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-12

Quando Heloísa iniciar a divisão das doações, o sistema deve sugerir para cada entidade uma parte proporcional ao número de pessoas atendidas.

**Critérios de aceite**

- Dadas só duas entidades, com 20 e 120 pessoas, e 140 kg para dividir, quando a divisão é iniciada, então o sistema sugere 20 kg e 120 kg.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-13

Enquanto a divisão não estiver fechada, o sistema deve permitir que Heloísa altere a quantidade sugerida para cada entidade.

**Critérios de aceite**

- Dada uma sugestão de 20 kg para uma creche, quando Heloísa muda para 25 kg e fecha a divisão, então a divisão fechada mostra 25 kg para a creche.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-14

Se o cadastro da entidade estiver vencido, então o sistema deve bloquear a retirada dela até a renovação.

**Critérios de aceite**

- Dada uma entidade com cadastro vencido ontem, quando ela vem retirar, então o sistema mostra a retirada como bloqueada por cadastro vencido.
- Dada a mesma entidade, quando o cadastro é renovado, então a retirada fica liberada.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RF-15

O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados.

**Critérios de aceite**

- Dado um doador com 100 kg e 50 kg registrados em março, quando o relatório de março é gerado, então o PDF desse doador mostra 150 kg.
- O PDF de um doador não mostra dados de outro doador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:19`

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

### RF-16

O sistema deve mostrar o total de quilos descartados em cada mês.

**Critérios de aceite**

- Dados dois descartes em março, de 8 kg e 12 kg, quando Heloísa consulta março, então o sistema mostra 20 kg descartados.

**Origem:** inferido, ver as perguntas em aberto.

### RF-17

Quando uma entidade retirar doações, o sistema deve registrar a entidade, a data e o peso retirado por categoria.

**Critérios de aceite**

- Dada uma retirada de 20 kg de hortifruti por uma creche, quando o voluntário salva, então a retirada aparece com a creche, a data e os 20 kg de hortifruti.

**Origem:** inferido, ver as perguntas em aberto.

### RF-18

O sistema deve manter um cadastro de parceiros com nome, endereço e dias de coleta.

**Critérios de aceite**

- Dado um parceiro novo cadastrado, quando o voluntário registra uma coleta, então o parceiro aparece na lista para escolha.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

### RNF-01

O sistema deve enviar 100% dos registros feitos sem internet no galpão.

**Critérios de aceite**

- Com 20 registros feitos em modo avião, os 20 chegam ao sistema depois que o sinal volta.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RNF-02

O sistema deve permitir o registro completo da coleta no celular do próprio voluntário.

**Critérios de aceite**

- No celular de um voluntário, dá para entrar com o login, registrar uma coleta e salvar sem usar computador.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

## Regras de negócio

### RN-01

As entidades retiram doações no galpão somente às terças e quintas.

**Critérios de aceite**

- O sistema não oferece como data de retirada nenhum dia que não seja terça ou quinta.

**Origem:** Heloísa, reunião 2026-02-03-1500 `01:56`

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

### RN-02

A entidade precisa renovar o cadastro todo ano, com a apresentação da documentação.

**Critérios de aceite**

- Sem a confirmação de que a documentação foi entregue, o sistema não aceita a renovação.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

## Glossário

- **Parceiro**: Supermercado ou padaria que doa alimentos ao instituto. Também chamado de doador. São 18 hoje.
- **Entidade**: Instituição cadastrada que recebe as doações, como creche, asilo ou casa de acolhida. São 35 hoje.
- **Voluntário**: Pessoa que faz coletas ou trabalha no galpão e registra no sistema o que coletou.
- **Coleta**: Busca das doações no parceiro, feita pelo voluntário.
- **Galpão**: Local do instituto onde as doações são pesadas, separadas, guardadas e retiradas.
- **Categoria**: Tipo de alimento doado. Na reunião foram citados hortifruti, pão, laticínio e secos.
- **Secos**: Alimentos como arroz, macarrão e enlatados.
- **Item**: Alimento doado que está no galpão. Falta definir se é uma unidade, uma caixa ou um lote (PA-16).
- **Separação**: Trabalho no galpão em que a validade é anotada e os itens que vão sair são escolhidos.
- **Divisão**: Definição de quanto cada entidade recebe das doações disponíveis.
- **Retirada**: Ida da entidade ao galpão para buscar as doações.
- **Descarte**: Alimento jogado fora, por exemplo porque venceu.

## Perguntas em aberto

- **PA-01.** Hortifruti não tem etiqueta e hoje é avaliado no olho. Como o sistema deve tratar a validade dele no registro, no aviso e na ordem de saída? (sobre RF-05, RF-08, RF-09)
- **PA-02.** Quem pode ajustar e fechar a divisão quando Heloísa estiver de férias? (sobre RF-12, RF-13)
- **PA-03.** As entidades vão poder ver o que há no galpão antes de vir? Wagner recebe ligações toda segunda, e Heloísa receia que elas queiram escolher. (sobre RF-12)
- **PA-04.** Quem recebe o aviso de vencimento, e por onde (na tela do sistema, por WhatsApp, por e-mail)? (sobre RF-08)
- **PA-05.** O aviso de dois dias foi escolhido para dar tempo de mandar na próxima retirada. Mas um item que vence na segunda gera aviso no sábado, e a próxima retirada é só na terça. O que fazer nesses casos? (sobre RF-08, RN-01)
- **PA-06.** O peso é lançado por categoria, mas o relatório precisa dos quilos de cada doador. Quando a Kombi traz doações de vários parceiros, dá para pesar as de cada parceiro separadamente? (sobre RF-02, RF-15)
- **PA-07.** As categorias são só hortifruti, pão, laticínio e secos, ou há outras? (sobre RF-01, RF-02)
- **PA-08.** A divisão proporcional é feita sobre o peso total ou dentro de cada categoria? (sobre RF-12)
- **PA-09.** Quais documentos a entidade apresenta na renovação, e o sistema precisa guardar cópia deles? O ano conta da data da renovação ou há uma data única para todas? (sobre RN-02, RF-14)
- **PA-10.** O motivo do descarte sai de uma lista fixa ou é texto livre? Se for lista, quais são os motivos? (sobre RF-10)
- **PA-11.** Heloísa quer saber quanto se perde de verdade. Um total de quilos descartados por mês atende? (sobre RF-16)
- **PA-12.** O sistema deve registrar o que cada entidade retirou? Ninguém pediu isso na reunião, mas sem esse registro o sistema não sabe o que ainda está no galpão. (sobre RF-17)
- **PA-13.** O sistema precisa de um cadastro de parceiros que vocês mesmos atualizem? Quem poderia incluir ou alterar um parceiro? (sobre RF-18)
- **PA-14.** Quem vai montar a lista atualizada das entidades, com o número de pessoas de cada uma, e até quando? (sobre RF-11)
- **PA-15.** Quais celulares os voluntários usam (Android, iPhone, modelos mais antigos)? (sobre RNF-02)
- **PA-16.** Na separação, a validade é anotada para cada unidade, para cada caixa ou para um lote de produtos com a mesma data? O aviso, a ordem de saída e o descarte seguem essa mesma unidade? (sobre RF-05, RF-08, RF-09, RF-10)
