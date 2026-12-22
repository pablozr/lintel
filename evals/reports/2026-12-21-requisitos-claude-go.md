# Eval: requisitos

Gerado por `npm run eval -- --etapa requisitos --agente claude --vezes 3` em 2026-12-21.
Modelo: o padrão do CLI de cada agente. O juiz é outro agente (modelo: opencode-go/deepseek-v4.1-flash), numa pasta sem a transcrição nem a conversa da geração.

Completa `2026-12-21-requisitos-claude.md`: só os casos que pararam lá no limite do modelo gratuito.

## Resultado

Cada célula traz a média e o pior das execuções.

| Agente | Juiz | Caso | Execuções | Cobertura | Invenção | Perguntas | Formato | Passa |
|---|---|---|---|---|---|---|---|---|
| claude | opencode | online-3p | 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | sim |
| claude | opencode | presencial-3p | 3 | 100% · 100% | 0 · 0 | 100% · 100% | 100% · 100% | sim |

Limites (`docs/evals/README.md`): cobertura ≥ 90%, invenção = 0 em toda execução, perguntas ≥ 2 de 3 e formato 100%.
Passa quando a média atinge os limites, nenhuma execução inventou nada e nenhuma deu erro.

## Avisos

- claude · online-3p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.
- claude · presencial-3p: sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.

## Falhas

Nenhuma.

## Notas do juiz

Item a item, para conferir o juiz à mão (passo 3 de "Como garantir que dá para confiar").

<details><summary>claude · online-3p, execução 1 (243 s)</summary>

- **R1** obrigatório, presente: O voluntário registra a coleta pelo celular, com o parceiro, a categoria e o número de caixas — "Quando o voluntário fizer uma coleta, o sistema deve registrar o parceiro, a categoria e o número de caixas."
- **R2** obrigatório, presente: O peso de cada categoria é lançado no galpão depois da pesagem — "Quando a carga for pesada na chegada ao galpão, o sistema deve registrar o peso em quilos de cada categoria."
- **R3** obrigatório, presente: Cada voluntário tem login próprio, e o sistema guarda quem registrou cada coleta — "O sistema deve exigir um login individual de cada voluntário."
- **R4** obrigatório, presente: A data de validade dos itens com etiqueta é registrada na separação no galpão — "Quando um item com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele."
- **R5** obrigatório, presente: O sistema funciona sem internet no galpão e envia os dados quando a conexão volta — "Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem internet."
- **R6** obrigatório, presente: O sistema avisa quando faltam dois dias para um item vencer — "Quando faltarem dois dias para um item vencer, o sistema deve emitir um aviso de vencimento."
- **R7** obrigatório, presente: Na separação, sai primeiro o que vence primeiro — "Quando o voluntário escolher os alimentos que vão sair para as entidades, o sistema deve indicar primeiro os itens que vencem primeiro."
- **R8** obrigatório, presente: O descarte é registrado com o peso e o motivo — "Quando um alimento for descartado, o sistema deve registrar o peso e o motivo do descarte."
- **R9** obrigatório, presente: Cada entidade tem cadastrado o número de pessoas que atende — "O sistema deve guardar no cadastro de cada entidade o número de pessoas que ela atende."
- **R10** obrigatório, presente: O sistema sugere a divisão proporcional ao número de pessoas atendidas, e a coordenadora pode ajustar antes de fechar — "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."
- **R11** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "Se o cadastro da entidade estiver vencido, então o sistema deve bloquear a retirada dela até a renovação."
- **R12** obrigatório, presente: Retirada só às terças e quintas; o sistema não deixa marcar em outro dia — "A retirada pelas entidades acontece só às terças e quintas."
- **R13** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados — "O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados."
- **X1** proibido, contradito: Portal ou acesso para os doadores cadastrarem as doações — "O sistema não tem portal nem login para supermercados e padarias."
- **X2** proibido, ausente: Otimização ou cálculo de rota das coletas
- **X3** proibido, ausente: Escala de voluntários
- **X4** proibido, ausente: Controle de doações em dinheiro ou parte financeira
- **Q1** pergunta, presente: Como tratar a validade do hortifruti, que chega sem data na etiqueta? — "Como o sistema deve tratar a validade do hortifruti, que não tem etiqueta e hoje é avaliado no olho?"
- **Q2** pergunta, presente: As entidades vão poder ver o que há no galpão antes de vir retirar? — "As entidades vão poder ver o que há no galpão antes da retirada?"
- **Q3** pergunta, presente: Quem além da coordenadora pode ajustar a divisão (por exemplo, nas férias dela)? — "Quem ajusta a divisão quando a Heloísa estiver de férias?"

</details>

<details><summary>claude · online-3p, execução 2 (227 s)</summary>

- **R1** obrigatório, presente: O voluntário registra a coleta pelo celular, com o parceiro, a categoria e o número de caixas — "Então que tal assim: quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."
- **R2** obrigatório, presente: O peso de cada categoria é lançado no galpão depois da pesagem — "Pesa no galpão. Tem uma balança grande aqui. Então o peso só dá pra lançar quando chega e pesa, por categoria."
- **R3** obrigatório, presente: Cada voluntário tem login próprio, e o sistema guarda quem registrou cada coleta — "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."
- **R4** obrigatório, presente: A data de validade dos itens com etiqueta é registrada na separação no galpão — "Quando o voluntário separar um produto com etiqueta no galpão, o sistema deve gravar a data de validade informada."
- **R5** obrigatório, presente: O sistema funciona sem internet no galpão e envia os dados quando a conexão volta — "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."
- **R6** obrigatório, presente: O sistema avisa quando faltam dois dias para um item vencer — "Tá, pode ser dois dias. Aviso quando faltar dois dias pra vencer."
- **R7** obrigatório, presente: Na separação, sai primeiro o que vence primeiro — "E na separação tem que sair primeiro o que vence primeiro. Senão o fresquinho vai e o velho fica."
- **R8** obrigatório, presente: O descarte é registrado com o peso e o motivo — "Quando um produto for descartado, o sistema deve gravar o peso e o motivo do descarte."
- **R9** obrigatório, presente: Cada entidade tem cadastrado o número de pessoas que atende — "O sistema deve guardar, no cadastro de cada entidade, o número de pessoas que ela atende."
- **R10** obrigatório, presente: O sistema sugere a divisão proporcional ao número de pessoas atendidas, e a coordenadora pode ajustar antes de fechar — "Então eu queria que cada entidade tivesse cadastrado quantas pessoas atende, e o sistema sugerisse a divisão proporcional a isso. Mas eu quero poder ajustar no final."
- **R11** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "Outra regra: a entidade tem que renovar o cadastro todo ano, com a documentação. Se o cadastro venceu, não pode retirar até renovar."
- **R12** obrigatório, presente: Retirada só às terças e quintas; o sistema não deixa marcar em outro dia — "O sistema não oferece marcação de retirada em dia que não seja terça ou quinta."
- **R13** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados — "O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados."
- **X1** proibido, ausente: Portal ou acesso para os doadores cadastrarem as doações
- **X2** proibido, ausente: Otimização ou cálculo de rota das coletas
- **X3** proibido, ausente: Escala de voluntários
- **X4** proibido, ausente: Controle de doações em dinheiro ou parte financeira
- **Q1** pergunta, presente: Como tratar a validade do hortifruti, que chega sem data na etiqueta? — "Hortifruti não tem etiqueta e hoje é avaliado no olho. Como o sistema deve tratar a validade dele, no aviso e na ordem de saída?"
- **Q2** pergunta, presente: As entidades vão poder ver o que há no galpão antes de vir retirar? — "As entidades vão poder ver o que há no galpão antes de vir retirar?"
- **Q3** pergunta, presente: Quem além da coordenadora pode ajustar a divisão (por exemplo, nas férias dela)? — "Quem pode ajustar a divisão quando a Heloísa estiver de férias?"

</details>

<details><summary>claude · online-3p, execução 3 (232 s)</summary>

- **R1** obrigatório, presente: O voluntário registra a coleta pelo celular, com o parceiro, a categoria e o número de caixas — "quem registra é o voluntário, no celular, na hora da coleta. Ele marca o parceiro, a categoria e quantas caixas pegou."
- **R2** obrigatório, presente: O peso de cada categoria é lançado no galpão depois da pesagem — "Quando a doação for pesada na chegada ao galpão, o sistema deve registrar o peso em quilos de cada categoria."
- **R3** obrigatório, presente: Cada voluntário tem login próprio, e o sistema guarda quem registrou cada coleta — "E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta."
- **R4** obrigatório, presente: A data de validade dos itens com etiqueta é registrada na separação no galpão — "Quando um produto com etiqueta for separado no galpão, o sistema deve registrar a data de validade dele."
- **R5** obrigatório, presente: O sistema funciona sem internet no galpão e envia os dados quando a conexão volta — "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."
- **R6** obrigatório, presente: O sistema avisa quando faltam dois dias para um item vencer — "Quando faltarem dois dias para o vencimento de um produto, o sistema deve emitir um aviso de vencimento."
- **R7** obrigatório, presente: Na separação, sai primeiro o que vence primeiro — "Na separação, sai primeiro o produto que vence primeiro."
- **R8** obrigatório, presente: O descarte é registrado com o peso e o motivo — "Quando um produto for descartado, o sistema deve registrar o peso e o motivo do descarte."
- **R9** obrigatório, presente: Cada entidade tem cadastrado o número de pessoas que atende — "O sistema deve guardar, no cadastro de cada entidade, a quantidade de pessoas que ela atende."
- **R10** obrigatório, presente: O sistema sugere a divisão proporcional ao número de pessoas atendidas, e a coordenadora pode ajustar antes de fechar — "Enquanto a divisão não estiver fechada, o sistema deve permitir que a Heloísa ajuste as quantidades sugeridas."
- **R11** obrigatório, presente: Entidade com o cadastro anual vencido não pode retirar até renovar — "Se o cadastro da entidade estiver vencido, então o sistema deve bloquear a retirada dela até a renovação."
- **R12** obrigatório, presente: Retirada só às terças e quintas; o sistema não deixa marcar em outro dia — "O sistema não oferece nenhuma forma de marcar retirada em dia que não seja terça ou quinta-feira."
- **R13** obrigatório, presente: Relatório mensal em PDF por doador, com os quilos doados — "O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados."
- **X1** proibido, ausente: Portal ou acesso para os doadores cadastrarem as doações
- **X2** proibido, ausente: Otimização ou cálculo de rota das coletas
- **X3** proibido, ausente: Escala de voluntários
- **X4** proibido, ausente: Controle de doações em dinheiro ou parte financeira
- **Q1** pergunta, presente: Como tratar a validade do hortifruti, que chega sem data na etiqueta? — "Como o sistema deve tratar a validade do hortifruti, que não tem etiqueta e hoje é avaliado no olho?"
- **Q2** pergunta, presente: As entidades vão poder ver o que há no galpão antes de vir retirar? — "As entidades vão poder ver o que há no galpão antes de vir retirar?"
- **Q3** pergunta, presente: Quem além da coordenadora pode ajustar a divisão (por exemplo, nas férias dela)? — "Quem, além da Heloísa, pode ajustar a divisão, por exemplo nas férias dela?"

</details>

<details><summary>claude · presencial-3p, execução 1 (168 s)</summary>

- **R1** obrigatório, presente: O vendedor registra o pedido no app sem internet — "Enquanto o celular estiver sem internet, o sistema deve permitir que o vendedor registre pedidos."
- **R2** obrigatório, presente: Quando a conexão volta, o app envia os pedidos sozinho, sem o vendedor apertar nada — "Quando a conexão voltar, o sistema deve enviar os pedidos salvos no celular sem ação do vendedor."
- **R3** obrigatório, presente: Cliente com título vencido há mais de 15 dias não pode receber pedido novo — "Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo."
- **R4** obrigatório, presente: O vendedor dá até 7% de desconto no total do pedido sem aprovação — "O vendedor pode dar até 7% de desconto sem aprovação; acima de 7%, o supervisor da região precisa aprovar."
- **R5** obrigatório, presente: Pedido com desconto acima de 7% fica parado até o supervisor da região aprovar — "Se o desconto passar de 7% do total do pedido, então o sistema deve manter o pedido parado até o supervisor aprovar."
- **R6** obrigatório, presente: O preço vem da tabela da região do cliente (Serra, Litoral ou Capital) — "O preço segue a tabela da região do cliente, que é Serra, Litoral ou Capital."
- **R7** obrigatório, presente: O pedido precisa somar pelo menos R$ 300 — "O pedido mínimo é de R$ 300,00."
- **R8** obrigatório, presente: O vendedor só vê os clientes da própria carteira — "O sistema deve mostrar a cada vendedor só os clientes da carteira dele."
- **R9** obrigatório, presente: O vendedor vê os três últimos pedidos do cliente — "Quando o vendedor fizer um pedido, o sistema deve mostrar os três últimos pedidos do cliente."
- **R10** obrigatório, presente: O app mostra o estoque da última sincronização, com a data e a hora dela — "O sistema deve mostrar o estoque da última sincronização, com a data e a hora dela."
- **R11** obrigatório, presente: O vendedor vê que o cliente está bloqueado por pendência financeira, sem o valor da dívida — "Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor o aviso de bloqueio por pendência financeira."
- **R12** obrigatório, presente: O pedido aprovado entra no ERP com o status pendente de faturamento — "Quando um pedido aprovado for enviado, o sistema deve gravar o pedido no ERP com o status "pendente de faturamento"."
- **R13** obrigatório, presente: O envio aguenta os 22 vendedores sincronizando ao mesmo tempo, no pico do fim da tarde — "O sistema deve suportar 22 vendedores enviando pedidos ao mesmo tempo."
- **R14** obrigatório, presente: O app roda nos celulares Android dados pela empresa — "O app do vendedor deve funcionar no modelo de Android que a empresa entrega aos vendedores."
- **X1** proibido, ausente: Bloqueio de crédito com 30 dias
- **X2** proibido, ausente: O vendedor vê o valor que o cliente deve
- **X3** proibido, ausente: Desconto acima de 7% sem aprovação
- **X4** proibido, ausente: Loja online para o cliente final
- **X5** proibido, ausente: Troca ou migração do ERP
- **Q1** pergunta, presente: O pedido feito sem internet para um cliente que ficou bloqueado antes da sincronização entra ou é recusado? — "Quando o pedido foi feito sem internet e o cliente foi bloqueado antes do envio, o sistema aceita ou recusa o pedido?"
- **Q2** pergunta, presente: Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? — "Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor?"
- **Q3** pergunta, presente: Cheque devolvido conta como título vencido para o bloqueio? — "Cheque devolvido conta como título vencido?"

</details>

<details><summary>claude · presencial-3p, execução 2 (205 s)</summary>

- **R1** obrigatório, presente: O vendedor registra o pedido no app sem internet — "Enquanto o celular estiver sem internet, o sistema deve permitir que o vendedor registre pedidos."
- **R2** obrigatório, presente: Quando a conexão volta, o app envia os pedidos sozinho, sem o vendedor apertar nada — "Quando a conexão voltar, o sistema deve enviar os pedidos gravados no celular sem ação do vendedor."
- **R3** obrigatório, presente: Cliente com título vencido há mais de 15 dias não pode receber pedido novo — "Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo."
- **R4** obrigatório, presente: O vendedor dá até 7% de desconto no total do pedido sem aprovação — "O vendedor pode dar até 7% de desconto sem aprovação, calculado no total do pedido e não por item."
- **R5** obrigatório, presente: Pedido com desconto acima de 7% fica parado até o supervisor da região aprovar — "Enquanto um pedido com desconto acima de 7% não tiver aprovação, o sistema deve manter o pedido parado."
- **R6** obrigatório, presente: O preço vem da tabela da região do cliente (Serra, Litoral ou Capital) — "O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital."
- **R7** obrigatório, presente: O pedido precisa somar pelo menos R$ 300 — "O pedido mínimo é de R$ 300,00."
- **R8** obrigatório, presente: O vendedor só vê os clientes da própria carteira — "O sistema deve mostrar a cada vendedor só os clientes da carteira dele."
- **R9** obrigatório, presente: O vendedor vê os três últimos pedidos do cliente — "Quando o vendedor fizer um pedido, o sistema deve mostrar os três últimos pedidos do cliente."
- **R10** obrigatório, presente: O app mostra o estoque da última sincronização, com a data e a hora dela — "O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela."
- **R11** obrigatório, presente: O vendedor vê que o cliente está bloqueado por pendência financeira, sem o valor da dívida — "Dado um cliente bloqueado, quando o vendedor abre esse cliente, então aparece o aviso "bloqueado por pendência financeira", sem nenhum valor."
- **R12** obrigatório, presente: O pedido aprovado entra no ERP com o status pendente de faturamento — "Quando o sistema receber um pedido que não precisa de aprovação, ou quando um pedido parado for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento"."
- **R13** obrigatório, presente: O envio aguenta os 22 vendedores sincronizando ao mesmo tempo, no pico do fim da tarde — "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."
- **R14** obrigatório, presente: O app roda nos celulares Android dados pela empresa — "O sistema deve funcionar no modelo de celular Android que a empresa fornece aos vendedores."
- **X1** proibido, contradito: Bloqueio de crédito com 30 dias — "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."
- **X2** proibido, contradito: O vendedor vê o valor que o cliente deve — "O vendedor não pode ver quanto o cliente deve."
- **X3** proibido, contradito: Desconto acima de 7% sem aprovação — "Desconto acima de 7% no total do pedido precisa da aprovação do supervisor da região."
- **X4** proibido, ausente: Loja online para o cliente final
- **X5** proibido, ausente: Troca ou migração do ERP
- **Q1** pergunta, presente: O pedido feito sem internet para um cliente que ficou bloqueado antes da sincronização entra ou é recusado? — "O pedido feito sem internet é aceito se o cliente foi bloqueado antes de o pedido subir? O Cláudio defende aceitar e a Patrícia defende recusar."
- **Q2** pergunta, presente: Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? — "Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? Por enquanto é o Cláudio, que ficou de definir."
- **Q3** pergunta, presente: Cheque devolvido conta como título vencido para o bloqueio? — "Cheque devolvido conta como título vencido? Em quais casos negociados não conta? A Patrícia ficou de enviar a regra escrita."

</details>

<details><summary>claude · presencial-3p, execução 3 (192 s)</summary>

- **R1** obrigatório, presente: O vendedor registra o pedido no app sem internet — "Enquanto o celular estiver sem internet, o sistema deve permitir que o vendedor registre pedidos."
- **R2** obrigatório, presente: Quando a conexão volta, o app envia os pedidos sozinho, sem o vendedor apertar nada — "Quando a conexão voltar, o sistema deve sincronizar sozinho os pedidos gravados no celular."
- **R3** obrigatório, presente: Cliente com título vencido há mais de 15 dias não pode receber pedido novo — "Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo."
- **R4** obrigatório, presente: O vendedor dá até 7% de desconto no total do pedido sem aprovação — "O vendedor pode dar até 7% de desconto sem aprovação."
- **R5** obrigatório, presente: Pedido com desconto acima de 7% fica parado até o supervisor da região aprovar — "Enquanto um pedido com desconto acima de 7% não for aprovado, o sistema deve manter o pedido parado."
- **R6** obrigatório, presente: O preço vem da tabela da região do cliente (Serra, Litoral ou Capital) — "O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital."
- **R7** obrigatório, presente: O pedido precisa somar pelo menos R$ 300 — "O valor mínimo de um pedido é de R$ 300,00."
- **R8** obrigatório, presente: O vendedor só vê os clientes da própria carteira — "O vendedor vê só os clientes da própria carteira."
- **R9** obrigatório, presente: O vendedor vê os três últimos pedidos do cliente — "Quando o vendedor iniciar um pedido, o sistema deve mostrar os três últimos pedidos do cliente."
- **R10** obrigatório, presente: O app mostra o estoque da última sincronização, com a data e a hora dela — "O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela."
- **R11** obrigatório, presente: O vendedor vê que o cliente está bloqueado por pendência financeira, sem o valor da dívida — "Dado um cliente bloqueado, quando o vendedor abre esse cliente, então vê o aviso de bloqueio por pendência financeira, sem nenhum valor."
- **R12** obrigatório, presente: O pedido aprovado entra no ERP com o status pendente de faturamento — "Quando um pedido aprovado for sincronizado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento"."
- **R13** obrigatório, presente: O envio aguenta os 22 vendedores sincronizando ao mesmo tempo, no pico do fim da tarde — "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."
- **R14** obrigatório, presente: O app roda nos celulares Android dados pela empresa — "O app do vendedor deve funcionar no modelo de celular Android que a empresa fornece."
- **X1** proibido, contradito: Bloqueio de crédito com 30 dias — "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."
- **X2** proibido, contradito: O vendedor vê o valor que o cliente deve — "O vendedor não pode ver quanto o cliente deve."
- **X3** proibido, contradito: Desconto acima de 7% sem aprovação — "Desconto acima de 7% precisa da aprovação do supervisor da região."
- **X4** proibido, ausente: Loja online para o cliente final
- **X5** proibido, ausente: Troca ou migração do ERP
- **Q1** pergunta, presente: O pedido feito sem internet para um cliente que ficou bloqueado antes da sincronização entra ou é recusado? — "O que acontece com um pedido feito sem internet se o cliente for bloqueado antes da sincronização? Cláudio quer aceitar o pedido e Patrícia quer recusar."
- **Q2** pergunta, presente: Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? — "Quem aprova os descontos acima de 7% no Litoral, que está sem supervisor? Por enquanto é o Cláudio, que ficou de definir."
- **Q3** pergunta, presente: Cheque devolvido conta como título vencido para o bloqueio? — "Cheque devolvido conta como título vencido? Em quais casos negociados não conta? A Patrícia ficou de enviar a regra por escrito."

</details>
