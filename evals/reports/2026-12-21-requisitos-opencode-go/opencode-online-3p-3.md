# Requisitos de Eval

_Gerado de requisitos.yaml: as mudanças vão no yaml, pelo chat da etapa._

## Requisitos funcionais

### RF-01

Quando o voluntário confirmar a coleta no celular, o sistema deve gravar o parceiro, a categoria e a quantidade de caixas.

**Critérios de aceite**

- No celular, o registro de uma coleta com parceiro, categoria e 4 caixas fica salvo com esses três dados.

**Origem:** Você, reunião 2026-02-03-1500 `02:35`

> Você: "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."

### RF-02

Quando a coleta chegar ao galpão, o sistema deve registrar o peso por categoria.

**Critérios de aceite**

- Na chegada, o peso de 12 kg de hortifruti fica gravado na categoria hortifruti.

**Origem:** Wagner, reunião 2026-02-03-1500 `02:54`

> Wagner: "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."

### RF-03

O sistema deve exigir login individual de cada voluntário para registrar coletas.

**Critérios de aceite**

- Sem login, o voluntário não abre o registro de coleta.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-04

O sistema deve registrar qual voluntário fez cada coleta.

**Critérios de aceite**

- A coleta registrada no celular de Wagner aparece no sistema como registrada por Wagner.

**Origem:** Heloísa, reunião 2026-02-03-1500 `03:14`

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

### RF-05

Enquanto o celular estiver sem conexão com a internet, o sistema deve permitir registrar a coleta no próprio aparelho.

**Critérios de aceite**

- Com o celular em modo avião, o voluntário conclui o registro de uma coleta e ela fica gravada no aparelho.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-06

Quando a conexão com a internet voltar, o sistema deve enviar os registros guardados no aparelho.

**Critérios de aceite**

- Um registro feito sem sinal é enviado ao sistema quando o celular volta a ter conexão.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-07

Quando o item com etiqueta for separado no galpão, o sistema deve registrar a data de validade da etiqueta.

**Critérios de aceite**

- Um item com etiqueta de validade 10/03/2026 fica gravado com a data 10/03/2026.

**Origem:** Wagner, reunião 2026-02-03-1500 `03:27`

> Wagner: "O que tem etiqueta, tem a data. Aí dá pra anotar a validade quando separa no galpão."

### RF-08

Quando faltarem dois dias para a data de validade de um item, o sistema deve emitir um aviso.

**Critérios de aceite**

- Um item com validade em 10/03/2026 gera aviso em 08/03/2026.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:13`

> Heloísa: "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."

### RF-09

O sistema deve registrar o descarte de alimento com o peso e o motivo.

**Critérios de aceite**

- Um descarte de 3 kg fica gravado com o peso 3 kg e o motivo informado.

**Origem:** Heloísa, reunião 2026-02-03-1500 `04:30`

> Heloísa: "Hoje não, mas eu quero. Quero registrar o descarte, com o peso e o motivo, pra saber quanto a gente perde de verdade."

### RF-10

O sistema deve manter no cadastro de cada entidade o número de pessoas atendidas.

**Critérios de aceite**

- O cadastro de uma entidade guarda 120 pessoas atendidas e mostra esse número na divisão.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-11

O sistema deve sugerir a divisão dos alimentos entre as entidades na proporção do número de pessoas atendidas.

**Critérios de aceite**

- Com duas entidades que atendem 20 e 120 pessoas, a sugestão fica na proporção de 1 para 6.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-12

O sistema deve permitir que Heloísa ajuste a divisão sugerida antes de fechá-la.

**Critérios de aceite**

- Heloísa altera a quantidade sugerida de uma entidade e a divisão é fechada com o valor alterado.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:18`

> Heloísa: "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."

### RF-13

O sistema deve gerar todo mês um relatório em PDF por doador com os quilos doados.

**Critérios de aceite**

- Para um doador com doações no mês, o PDF do mês mostra os quilos doados por ele.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:19`

> Heloísa: "Pedem. Os supermercados pedem um relatório pro balanço social deles. Eu queria tirar todo mês, um PDF por doador, com quantos quilos ele doou."

### RF-14

O sistema deve registrar a retirada de alimentos feita por cada entidade, com os itens e as quantidades.

**Critérios de aceite**

- Uma retirada registrada para uma entidade fica gravada com os itens e as quantidades retiradas.

**Origem:** inferido, ver as perguntas em aberto.

### RF-15

O sistema deve manter o cadastro dos parceiros doadores com nome, endereço e dias de coleta.

**Critérios de aceite**

- Um parceiro cadastrado com nome, endereço e dias de coleta aparece como opção no registro de coleta.

**Origem:** inferido, ver as perguntas em aberto.

### RF-16

Enquanto o celular estiver sem conexão com a internet, o sistema deve permitir registrar o peso da coleta no próprio aparelho.

**Critérios de aceite**

- Com o celular em modo avião, o lançamento de 12 kg de hortifruti fica gravado no aparelho.

**Origem:** Você, reunião 2026-02-03-1500 `03:44`

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

### RF-17

O sistema deve registrar a validade do cadastro de cada entidade.

**Critérios de aceite**

- O cadastro da entidade mostra a data de validade e fica marcado como vencido depois dessa data.

**Origem:** inferido, ver as perguntas em aberto.

## Requisitos não funcionais

Nenhum.

## Regras de negócio

### RN-01

As retiradas no galpão acontecem somente às terças e quintas-feiras.

**Critérios de aceite**

- Uma retirada marcada para quarta-feira é recusada pelo sistema.

**Origem:** Heloísa, reunião 2026-02-03-1500 `01:56`

> Heloísa: "Só. Nem precisa deixar marcar retirada em outro dia, porque não tem voluntário pra atender."

### RN-02

Na separação, sai primeiro o alimento que vence primeiro.

**Critérios de aceite**

- Com dois lotes do mesmo alimento, o de validade mais próxima é indicado primeiro na separação.

**Origem:** Wagner, reunião 2026-02-03-1500 `04:18`

> Wagner: "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."

### RN-03

A entidade deve renovar o cadastro todo ano, com a documentação.

**Critérios de aceite**

- Um cadastro renovado em 2026 passa a exigir nova renovação em 2027.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RN-04

A entidade com cadastro vencido não pode retirar alimentos até renovar o cadastro.

**Critérios de aceite**

- Ao registrar retirada para entidade com cadastro vencido, o sistema bloqueia a retirada até o cadastro ser renovado.

**Origem:** Heloísa, reunião 2026-02-03-1500 `05:45`

> Heloísa: "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."

### RN-05

O sistema trata só doação de comida; doação em dinheiro fica com a contadora.

**Critérios de aceite**

- O sistema não tem campo nem fluxo para registrar doação em dinheiro.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:58`

> Heloísa: "Isso fica pra depois. E doação em dinheiro também não entra, isso quem cuida é a contadora. Agora é só a comida."

### RN-06

A escala de voluntários fica fora desta versão do sistema.

**Critérios de aceite**

- O sistema não tem tela de escala de voluntários.

**Origem:** Heloísa, reunião 2026-02-03-1500 `06:58`

> Heloísa: "Isso fica pra depois. E doação em dinheiro também não entra, isso quem cuida é a contadora. Agora é só a comida."

### RN-07

O sistema não calcula a rota da Kombi; a rota fica com Wagner.

**Critérios de aceite**

- O sistema não exibe rota nem ordem de visitas aos parceiros.

**Origem:** Wagner, reunião 2026-02-03-1500 `06:39`

> Wagner: "Não precisa, não. Eu faço essa rota há seis anos, sei de cor onde tem fila e onde dá pra parar. Isso aí não."

### RN-08

O sistema não tem portal para supermercados; o registro da coleta fica com o voluntário.

**Critérios de aceite**

- O sistema não tem portal de acesso para supermercados.

**Origem:** Heloísa, reunião 2026-02-03-1500 `02:45`

> Heloísa: "Melhor. Fica assim então, quem registra é o voluntário na coleta. Esquece o portal."

## Glossário

- **Coleta**: Retirada de alimentos doados em um parceiro, registrada pelo voluntário no celular.
- **Parceiro**: Supermercado ou padaria que doa alimentos ao instituto.
- **Entidade**: Creche, asilo ou casa de acolhida cadastrada que retira alimentos no galpão.
- **Descarte**: Saída de alimento vencido ou impróprio, registrada com peso e motivo.
- **Separação**: Organização dos alimentos no galpão para a retirada pelas entidades.

## Perguntas em aberto

- **PA-01.** Como registrar a validade do hortifruti, que não tem etiqueta e hoje é avaliado no olho? (sobre RF-07)
- **PA-02.** Quem ajusta a divisão sugerida quando Heloísa estiver de férias? (sobre RF-12)
- **PA-03.** As entidades podem ver o que tem no galpão antes de vir retirar?
- **PA-04.** Quem vai montar a lista atualizada das entidades com o número de pessoas que cada uma atende? (sobre RF-10)
- **PA-05.** Para quem e por qual canal o aviso de vencimento deve ser enviado? (sobre RF-08)
- **PA-06.** Quem registra no sistema a retirada feita pelas entidades no galpão? (sobre RF-14)
- **PA-07.** Quem mantém o cadastro dos parceiros atualizado depois da lista inicial enviada por Heloísa? (sobre RF-15)
- **PA-08.** Como o sistema deve registrar a renovação do cadastro da entidade e quais documentos devem ser exigidos? (sobre RF-17)
