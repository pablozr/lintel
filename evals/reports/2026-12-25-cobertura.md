# Eval: falas sem requisito

Gerado por `npm run eval -- --etapa cobertura --agente claude --vezes 3` em 2026-12-25.
Modelo: o padrão do CLI de cada agente. Sem juiz: tudo é conferido por código.

## Resultado

| Agente | Caso | Execução | Removidos | Achados | Na fala exata | Falas na lista | Acerto por acaso | Tempo |
|---|---|---|---|---|---|---|---|---|
| claude | jargao | 1 | 5 | 4 | 4 | 5 | 26% | 29 s |
| claude | jargao | 2 | 5 | 3 | 3 | 3 | 16% | 29 s |
| claude | jargao | 3 | 5 | 5 | 5 | 5 | 26% | 27 s |
| claude | online-2p | 1 | 5 | 5 | 5 | 6 | 26% | 22 s |
| claude | online-2p | 2 | 5 | 5 | 5 | 6 | 26% | 24 s |
| claude | online-2p | 3 | 5 | 5 | 5 | 6 | 26% | 21 s |
| claude | online-3p | 1 | 5 | 5 | 5 | 7 | 24% | 25 s |
| claude | online-3p | 2 | 5 | 5 | 5 | 7 | 24% | 23 s |
| claude | online-3p | 3 | 5 | 5 | 5 | 7 | 24% | 25 s |
| claude | presencial-3p | 1 | 5 | 5 | 5 | 7 | 27% | 23 s |
| claude | presencial-3p | 2 | 5 | 5 | 5 | 7 | 27% | 24 s |
| claude | presencial-3p | 3 | 5 | 5 | 5 | 7 | 27% | 24 s |

**claude:** achou 57 de 60 (95%), 57 na fala exata (95%). Meta: 80%. Passa.

De cada caso saem 5 itens, espaçados pela reunião, entre os que são os únicos a citar a fala deles; saem junto as perguntas em aberto sobre eles.
Achado é a lista ter a fala de origem do item ou a vizinha imediata. "Acerto por acaso" é a fração das falas da reunião que contaria como achada com a mesma lista.

## Item por item

### claude · jargao, execução 1

- achado (exata): RN-01, 01:16, Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após uma hora, para evitar a rejeição 656 (consumo indevido). → Quando a consulta não trouxer documento novo, esperar uma hora antes de consultar de novo, sem ficar insistindo, para a SEFAZ não bloquear o CNPJ.
- achado (exata): RN-02, 01:59, A confirmação da operação só pode ser feita depois que o almoxarifado der a entrada física. → Nunca confirmar a operação enquanto o almoxarifado não tiver dado a entrada física do material.
- achado (exata): RF-09, 02:24, Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta. → Dar um alerta quando a nota ficar com ciência e sem confirmação por mais de trinta dias.
- achado (exata): RNF-01, 04:29, O sistema deve guardar o XML das notas por cinco anos. → Guardar o XML por cinco anos, para apresentar se a fiscalização pedir.
- **não achado**: RN-07, 05:28, O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora.

A lista toda:

- 00:16: Dar conta de umas mil e oitocentas notas de fornecedor por mês.
- 01:16: Quando a consulta não trouxer documento novo, esperar uma hora antes de consultar de novo, sem ficar insistindo, para a SEFAZ não bloquear o CNPJ.
- 01:59: Nunca confirmar a operação enquanto o almoxarifado não tiver dado a entrada física do material.
- 02:24: Dar um alerta quando a nota ficar com ciência e sem confirmação por mais de trinta dias.
- 04:29: Guardar o XML por cinco anos, para apresentar se a fiscalização pedir.

### claude · jargao, execução 2

- **não achado**: RN-01, 01:16, Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após uma hora, para evitar a rejeição 656 (consumo indevido).
- **não achado**: RN-02, 01:59, A confirmação da operação só pode ser feita depois que o almoxarifado der a entrada física.
- achado (exata): RF-09, 02:24, Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta. → Alertar quando uma nota ficar com ciência e sem confirmação por mais de trinta dias, porque às vezes o material chega e o almoxarifado esquece de dar entrada.
- achado (exata): RNF-01, 04:29, O sistema deve guardar o XML das notas por cinco anos. → Guardar o XML por cinco anos, para ter o arquivo se a fiscalização pedir.
- achado (exata): RN-07, 05:28, O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora. → Cuidar só da entrada de notas; a emissão de nota de saída continua no ERP e o SPED continua com o contador, os dois fora deste projeto.

A lista toda:

- 02:24: Alertar quando uma nota ficar com ciência e sem confirmação por mais de trinta dias, porque às vezes o material chega e o almoxarifado esquece de dar entrada.
- 04:29: Guardar o XML por cinco anos, para ter o arquivo se a fiscalização pedir.
- 05:28: Cuidar só da entrada de notas; a emissão de nota de saída continua no ERP e o SPED continua com o contador, os dois fora deste projeto.

### claude · jargao, execução 3

- achado (exata): RN-01, 01:16, Depois de uma consulta sem documento novo, o mesmo CNPJ só pode ser consultado de novo após uma hora, para evitar a rejeição 656 (consumo indevido). → Quando a consulta à SEFAZ não trouxer documento novo, esperar uma hora antes de consultar aquele CNPJ de novo, sem ficar insistindo, para não levar a rejeição 656 e ter o CNPJ bloqueado.
- achado (exata): RN-02, 01:59, A confirmação da operação só pode ser feita depois que o almoxarifado der a entrada física. → Nunca confirmar a operação enquanto o material não chegou e o almoxarifado não conferiu e deu entrada física.
- achado (exata): RF-09, 02:24, Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta. → Alertar quando uma nota ficar com ciência e sem confirmação por mais de trinta dias.
- achado (exata): RNF-01, 04:29, O sistema deve guardar o XML das notas por cinco anos. → Guardar o XML por cinco anos, para ter o arquivo se a fiscalização pedir.
- achado (exata): RN-07, 05:28, O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora. → Tratar só a entrada de notas; nota de saída e SPED ficam fora do projeto e continuam como são hoje.

### claude · online-2p, execução 1

- achado (exata): RN-08, 00:59, Cada sessão dura 50 minutos e é seguida de 10 minutos para arrumar a sala. → Cada sessão dura 50 minutos, e a agenda precisa deixar 10 minutos entre uma sessão e outra para arrumar a sala.
- achado (exata): RN-01, 02:16, A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela. → A avaliação não pode ser marcada pelo link, só pela recepção, e o paciente só pode marcar sessões depois de passar por ela.
- achado (exata): RN-09, 03:41, A cobrança da falta é resolvida pela recepção, fora do sistema. → A falta é cobrada no particular e conta como sessão usada no convênio, mas quem resolve isso é a recepção, fora do sistema por enquanto.
- achado (exata): RF-12, 05:40, O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda. → O próprio fisioterapeuta tem que poder bloquear os horários dele, por férias, curso, médico ou o que for.
- achado (exata): RN-10, 06:19, O pagamento é feito na recepção, no cartão ou no Pix, fora do sistema. → O paciente não paga pelo link; o pagamento continua na recepção, no cartão ou no Pix.

### claude · online-2p, execução 2

- achado (exata): RN-08, 00:59, Cada sessão dura 50 minutos e é seguida de 10 minutos para arrumar a sala. → Marcar sessões de cinquenta minutos e deixar dez minutos livres entre uma e outra, para arrumar a sala.
- achado (exata): RN-01, 02:16, A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela. → Não deixar marcar a avaliação pelo link, só pela recepção, e só liberar as sessões para o paciente depois da avaliação.
- achado (exata): RN-09, 03:41, A cobrança da falta é resolvida pela recepção, fora do sistema. → Deixar a cobrança da falta fora do sistema por enquanto. A recepção resolve, tanto a cobrança do particular quanto a falta que conta como sessão usada no convênio.
- achado (exata): RF-12, 05:40, O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda. → O próprio fisioterapeuta poder bloquear os horários dele, por férias, curso, médico ou o que for.
- achado (exata): RN-10, 06:19, O pagamento é feito na recepção, no cartão ou no Pix, fora do sistema. → Manter o pagamento na recepção, no cartão ou no Pix, sem pagamento pelo link por enquanto.

### claude · online-2p, execução 3

- achado (exata): RN-08, 00:59, Cada sessão dura 50 minutos e é seguida de 10 minutos para arrumar a sala. → A sessão dura cinquenta minutos, e a agenda precisa deixar dez minutos livres entre uma e outra para arrumar a sala.
- achado (exata): RN-01, 02:16, A avaliação é marcada só pela recepção, e o paciente só marca sessões pelo link depois dela. → A avaliação não pode ser marcada pelo link, só pela recepção, e o paciente só marca sessões depois de passar por ela.
- achado (exata): RN-09, 03:41, A cobrança da falta é resolvida pela recepção, fora do sistema. → A falta é cobrada no particular e conta como sessão usada no convênio, mas quem resolve isso é a recepção, fora do sistema por enquanto.
- achado (exata): RF-12, 05:40, O sistema deve permitir que o fisioterapeuta bloqueie horários da própria agenda. → O próprio fisioterapeuta tem que poder bloquear os horários dele, por férias, curso, médico ou o que for.
- achado (exata): RN-10, 06:19, O pagamento é feito na recepção, no cartão ou no Pix, fora do sistema. → O paciente não paga pelo link; o pagamento continua na recepção, no cartão ou no Pix.

### claude · online-3p, execução 1

- achado (exata): RN-01, 01:56, A retirada pelas entidades acontece só às terças e quintas. → Só deixar marcar retirada na terça e na quinta, porque nos outros dias não tem voluntário para atender.
- achado (exata): RF-02, 02:54, Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria. → Lançar o peso dos alimentos, por categoria, quando chegam e são pesados no galpão.
- achado (exata): RF-06, 04:13, Quando faltarem dois dias para um alimento vencer, o sistema deve emitir um aviso de vencimento. → Avisar quando faltarem dois dias para um alimento vencer.
- achado (exata): RN-02, 04:18, Na separação, sai primeiro o alimento que vence primeiro. → Na separação, fazer sair primeiro o que vence primeiro.
- achado (exata): RF-11, 06:19, O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados. → Tirar todo mês um relatório em PDF por doador, com quantos quilos ele doou.

### claude · online-3p, execução 2

- achado (exata): RN-01, 01:56, A retirada pelas entidades acontece só às terças e quintas. → Só deixar marcar retirada às terças e quintas, porque nos outros dias não tem voluntário para atender.
- achado (exata): RF-02, 02:54, Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria. → Lançar o peso por categoria quando a doação chega ao galpão e passa na balança.
- achado (exata): RF-06, 04:13, Quando faltarem dois dias para um alimento vencer, o sistema deve emitir um aviso de vencimento. → Avisar quando faltarem dois dias para um alimento vencer.
- achado (exata): RN-02, 04:18, Na separação, sai primeiro o alimento que vence primeiro. → Na separação, fazer sair primeiro o que vence primeiro.
- achado (exata): RF-11, 06:19, O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados. → Tirar todo mês um relatório em PDF por doador, com quantos quilos ele doou, para o balanço social dos supermercados.

### claude · online-3p, execução 3

- achado (exata): RN-01, 01:56, A retirada pelas entidades acontece só às terças e quintas. → Só deixar marcar retirada às terças e quintas, porque nos outros dias não tem voluntário para atender.
- achado (exata): RF-02, 02:54, Quando a doação chegar ao galpão e for pesada, o sistema deve registrar o peso de cada categoria. → Lançar o peso do que chegou, por categoria, quando a coleta é pesada na balança do galpão.
- achado (exata): RF-06, 04:13, Quando faltarem dois dias para um alimento vencer, o sistema deve emitir um aviso de vencimento. → Avisar quando faltarem dois dias para um alimento vencer.
- achado (exata): RN-02, 04:18, Na separação, sai primeiro o alimento que vence primeiro. → Na separação, fazer sair primeiro o que vence primeiro, para o velho não ficar parado no galpão.
- achado (exata): RF-11, 06:19, O sistema deve gerar, para cada mês, um relatório em PDF por doador com o total de quilos doados. → Tirar todo mês um relatório em PDF por doador, com quantos quilos ele doou, para o balanço social dos supermercados.

### claude · presencial-3p, execução 1

- achado (exata): RF-01, 01:20, Enquanto o aparelho estiver sem internet, o sistema deve permitir que o vendedor registre pedidos. → O vendedor precisa conseguir fazer e gravar o pedido no app sem internet, mesmo que fique a manhã inteira sem sinal.
- achado (exata): RN-01, 01:48, O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital. → O preço do pedido tem que sair da tabela da região do cliente (Serra, Litoral ou Capital).
- achado (exata): RN-06, 03:37, Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo. → Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.
- achado (exata): RF-06, 05:23, Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente. → Na hora de fazer o pedido, o vendedor precisa ver os três últimos pedidos do cliente.
- achado (exata): RF-08, 06:02, Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento". → O pedido aprovado tem que entrar no ERP com o status "pendente de faturamento".

### claude · presencial-3p, execução 2

- achado (exata): RF-01, 01:20, Enquanto o aparelho estiver sem internet, o sistema deve permitir que o vendedor registre pedidos. → O vendedor tem que conseguir fazer o pedido sem internet, mesmo ficando a manhã inteira sem sinal.
- achado (exata): RN-01, 01:48, O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital. → O preço sai da tabela da região do cliente, e são três: Serra, Litoral e Capital.
- achado (exata): RN-06, 03:37, Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo. → Cliente com título vencido há mais de quinze dias fica bloqueado para pedido novo.
- achado (exata): RF-06, 05:23, Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente. → Na hora de fazer o pedido, mostrar ao vendedor os três últimos pedidos do cliente.
- achado (exata): RF-08, 06:02, Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento". → O pedido aprovado entra no ERP com o status "pendente de faturamento".

### claude · presencial-3p, execução 3

- achado (exata): RF-01, 01:20, Enquanto o aparelho estiver sem internet, o sistema deve permitir que o vendedor registre pedidos. → O vendedor tem que conseguir fazer o pedido sem internet, porque na Serra fica a manhã inteira sem sinal.
- achado (exata): RN-01, 01:48, O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital. → O preço sai da tabela da região do cliente (Serra, Litoral ou Capital); o cliente da Serra paga pela tabela da Serra.
- achado (exata): RN-06, 03:37, Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo. → Cliente com título vencido há mais de quinze dias fica bloqueado para pedido novo.
- achado (exata): RF-06, 05:23, Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente. → Mostrar ao vendedor os três últimos pedidos do cliente na hora de fazer o pedido.
- achado (exata): RF-08, 06:02, Quando um pedido for aprovado, o sistema deve gravá-lo no ERP com o status "pendente de faturamento". → O pedido aprovado entra no ERP, pela API dele, com o status "pendente de faturamento".
