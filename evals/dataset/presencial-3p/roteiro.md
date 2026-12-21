# presencial-3p: pedidos dos vendedores da Distribuidora Serra Azul

Reunião numa sala, 4 pessoas e um microfone só (o do notebook, no meio da mesa), de 15 a 20 min. É o pior caso de áudio e de separação de falantes.

- **Rafael** (você): quem vai fazer o sistema.
- **Cláudio**: diretor comercial da Serra Azul.
- **Patrícia**: gerente financeira.
- **Diego**: analista de TI, cuida do ERP.

## Como encenar

- Grave no modo presencial do Lintel, com o notebook no meio da mesa. Ninguém usa fone.
- Leia a cena uma vez, depois fale do seu jeito, olhando o roteiro só para não pular nada.
- As falas em **negrito** carregam um item do gabarito (`checklist.yaml`, campo `fala`). Elas precisam ser ditas, com estas ou outras palavras, mas com o mesmo conteúdo. O resto pode mudar à vontade.
- Onde o roteiro marca _(junto com…)_, falem por cima de verdade: é o que o caso testa. Conversa paralela também vale.
- Não acrescente fatos novos: prazo, preço, outro sistema.
- Depois de gravar, siga o `evals/dataset/README.md`.

## Roteiro

F01 · Rafael: Bom, pessoal, obrigado por virem. Vou gravar a reunião pra não perder nada, tudo bem?

F02 · Cláudio: Claro, pode gravar.

**F03 · Rafael: Então, só pra todo mundo se situar: eu sou o Rafael, vou fazer o sistema de pedidos. Aqui tem o Cláudio, do comercial, a Patrícia, do financeiro, e o Diego, da TI.**

F04 · Diego: Isso. E eu cuido do ERP, então qualquer coisa de integração é comigo.

F05 · Rafael: Ótimo. Cláudio, me conta como o vendedor faz o pedido hoje.

**F06 · Cláudio: Hoje são vinte e dois vendedores na rua. Eles anotam o pedido num talão de papel ou numa planilha no celular, tiram foto e mandam pelo WhatsApp. Aí as meninas do escritório digitam tudo no ERP.**

F07 · Patrícia: E erram, né. Não por culpa delas, a foto vem torta, a letra do vendedor é horrível...

F08 · Cláudio: _(rindo)_ A letra do Jorginho é um crime.

**F09 · Cláudio: Mas o problema maior é o tempo. O pedido que o vendedor tira hoje só entra no sistema amanhã. Perde um dia inteiro.**

F10 · Rafael: Entendi. E o vendedor usa que celular?

**F11 · Diego: A empresa dá um Android pra cada um. Tudo igual, mesmo modelo.**

F12 · Rafael: Ótimo, facilita. E internet? Eles têm sinal na rota?

**F13 · Cláudio: Aí que tá. Na região da Serra não pega nada. O vendedor fica a manhã inteira sem sinal. Então tem que funcionar sem internet, de qualquer jeito.**

F14 · Rafael: Tá. Então o vendedor faz o pedido offline e...

**F15 · Diego: _(junto com Rafael)_ E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar.**

F16 · Rafael: Sincroniza sozinho quando a conexão voltar. Anotado.

F17 · Rafael: Agora, preço. A tabela é uma só?

**F18 · Cláudio: Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra.**

F19 · Rafael: E o vendedor pode dar desconto?

**F20 · Cláudio: Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar.**

F21 · Patrícia: E isso é por pedido, né, Cláudio? Não é por item.

F22 · Cláudio: É, sete no total do pedido.

F23 · Rafael: E esse pedido com desconto maior fica esperando o supervisor?

F24 · Cláudio: Fica parado até ele aprovar. Ele aprova pelo celular mesmo.

F25 · Rafael: Tá. E todas as regiões têm supervisor?

F26 · Cláudio: A Serra e a Capital têm. O Litoral tá sem, o Marcos saiu mês passado.

F27 · Rafael: E aí, no Litoral, quem aprova?

F28 · Cláudio: Hum. Por enquanto sou eu, mas eu não quero ficar aprovando pedido o dia inteiro. Deixa eu ver isso.

F29 · Rafael: Fica em aberto então. Tem pedido mínimo?

**F30 · Cláudio: Trezentos reais. Abaixo disso não compensa mandar o caminhão.**

F31 · Rafael: Patrícia, e a parte do crédito? Como funciona hoje?

F32 · Patrícia: Hoje é o caos. O vendedor vende pra cliente que tá devendo, a gente só descobre na hora de faturar, aí tem que ligar pro cliente, segurar a carga...

F33 · Cláudio: Por isso eu queria que o sistema bloqueasse. Cliente com boleto vencido há mais de trinta dias, não deixa o vendedor fazer pedido.

F34 · Patrícia: Trinta não, Cláudio. Trinta é muito.

F35 · Cláudio: Ué, mas a política é trinta.

F36 · Patrícia: A política _era_ trinta. Mudou em outubro, depois daquele calote da rede de mercados. Agora é quinze.

F37 · Cláudio: Ah, é verdade, esqueci. Você mandou aquele e-mail.

**F38 · Patrícia: Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta.**

F39 · Rafael: Quinze dias. Corrigido.

F40 · Diego: _(baixo, para Patrícia)_ Aquele calote foi da rede do Seu Antônio?

F41 · Patrícia: _(baixo)_ Foi. Depois te conto.

F42 · Rafael: E cheque devolvido, conta como título vencido?

F43 · Patrícia: Olha... deveria contar, mas tem uns casos que a gente negocia. Deixa eu escrever a regra certinha e te mando.

**F44 · Patrícia: Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum.**

F45 · Cláudio: É, senão o vendedor vai lá e comenta com o cliente, aí vira fofoca.

F46 · Rafael: Faz sentido. Agora, uma situação: o vendedor tá na Serra, sem sinal, e faz um pedido pra um cliente. Enquanto isso, no escritório, esse cliente ficou bloqueado. Quando o pedido sobe, o que acontece?

F47 · Cláudio: Ah, aí aceita, né. O vendedor não tinha como saber.

F48 · Patrícia: Não, aí não. Se o cliente tá bloqueado, tá bloqueado. Não pode entrar.

F49 · Cláudio: Mas aí o vendedor fica com cara de bobo na frente do cliente.

F50 · Patrícia: Melhor do que a gente mandar carga pra quem não paga.

F51 · Rafael: Tá, vocês dois têm um ponto. Isso eu deixo anotado como pergunta, vocês decidem depois?

F52 · Cláudio: Deixa. A gente conversa.

F53 · Rafael: E o vendedor, ele vê todos os clientes da empresa?

**F54 · Cláudio: Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros.**

F55 · Rafael: E na hora de fazer o pedido, ajuda ele ver o que o cliente comprou antes?

**F56 · Cláudio: Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?"**

F57 · Rafael: E estoque? O vendedor precisa ver?

**F58 · Diego: Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado.**

F59 · Rafael: Boa. Diego, agora a integração. Como o pedido entra no ERP?

F60 · Diego: O ERP tem uma API. Não é a coisa mais moderna do mundo, mas funciona.

**F61 · Diego: O pedido aprovado entra no ERP com o status "pendente de faturamento". Daí pra frente é o processo normal do escritório.**

F62 · Rafael: E volume? Quantos pedidos sobem ao mesmo tempo?

**F63 · Diego: O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso.**

F64 · Cláudio: E a gente pensou em trocar o ERP ano passado, né, Diego?

F65 · Diego: Pensou, mas desistiu. Isso não tá em pauta, Rafael, pode esquecer.

F66 · Cláudio: Ah, Rafael, e aproveitando: dava pra fazer também uma loja online, pro cliente final comprar direto?

F67 · Patrícia: _(junto com Diego)_ Cláudio...

F68 · Diego: _(junto com Patrícia)_ Uma coisa de cada vez.

**F69 · Cláudio: _(rindo)_ Tá bom, tá bom. Esquece a loja online. Primeiro o pedido dos vendedores.**

F70 · Rafael: Combinado. Deixa eu repassar: app no Android, funciona sem internet e sincroniza sozinho, tabela por região, desconto até sete por cento, acima disso o supervisor aprova, pedido mínimo de trezentos, bloqueio com quinze dias de atraso, vendedor não vê o valor da dívida, só a carteira dele, três últimos pedidos, estoque da última sincronização e o pedido entra no ERP como pendente de faturamento.

F71 · Cláudio: Perfeito.

F72 · Rafael: E pra eu andar, preciso de algumas coisas.

**F73 · Diego: A documentação da API eu te mando, e libero um acesso no ambiente de homologação do ERP.**

**F74 · Patrícia: E eu te mando a regra de crédito escrita, com o caso do cheque devolvido.**

**F75 · Cláudio: E eu vejo quem vai aprovar os descontos no Litoral.**

F76 · Rafael: Ótimo. Obrigado, pessoal.

F77 · Patrícia: Obrigada, Rafael.
