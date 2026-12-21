# Ata da reunião 2026-01-13-1400

## Resumo
A reunião levantou os requisitos do sistema de pedidos para os vendedores de rua, que Rafael vai construir. Ficou decidido um app Android que funciona sem internet e sincroniza sozinho, com tabela de preço por região, desconto de até 7% sem aprovação e pedido mínimo de R$ 300. O cliente com título vencido há mais de 15 dias fica bloqueado, e o vendedor não vê o valor da dívida. O pedido aprovado entra no ERP pela API como "pendente de faturamento". Ficaram para depois quem aprova descontos no Litoral, a regra do cheque devolvido e o que fazer com pedido feito offline para cliente bloqueado nesse meio-tempo. Troca de ERP e loja online ficaram fora do escopo.

## Contexto
- **Participantes:** Rafael, que vai fazer o sistema de pedidos; Cláudio, do comercial; Patrícia, do financeiro; Diego, da TI, que cuida do ERP e das integrações. `00:09` `00:22`
- **Como é hoje:** são 22 vendedores na rua. Eles anotam o pedido em talão de papel ou planilha no celular, tiram foto e mandam pelo WhatsApp, e o escritório digita tudo no ERP. `00:33` A digitação tem erros por foto torta e letra ruim. `00:47` O pedido tirado hoje só entra no sistema amanhã: perde-se um dia inteiro. `00:58` No crédito, o vendedor vende para cliente devendo e o financeiro só descobre na hora de faturar, quando precisa ligar para o cliente e segurar a carga. `02:59` Na Serra não há sinal e o vendedor fica a manhã inteira offline. `01:20` O Litoral está sem supervisor desde que o Marcos saiu, e Cláudio aprova os descontos de lá por enquanto. `02:30` `02:39`

## Decisões
- **D1.** O app roda no Android que a empresa dá a cada vendedor, todos do mesmo modelo. Diego `01:10`
- **D2.** O app funciona sem internet e sincroniza sozinho quando o sinal volta, sem o vendedor apertar botão. Diego `01:33`
- **D3.** O preço segue a tabela da região do cliente: Serra, Litoral ou Capital. Cláudio `01:48`
- **D4.** O vendedor dá até 7% de desconto no total do pedido. Acima disso, o pedido fica parado até o supervisor da região aprovar pelo celular. Cláudio `02:02` `02:15` `02:22`
- **D5.** O pedido mínimo é de R$ 300. Cláudio `02:51`
- **D6.** Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo. A política mudou de 30 para 15 dias em outubro. Patrícia `03:26` `03:37`
- **D7.** O vendedor não vê quanto o cliente deve, só que ele está bloqueado por pendência financeira. Patrícia `04:04`
- **D8.** O vendedor vê só os clientes da carteira dele. Cláudio `05:09`
- **D9.** O app mostra os três últimos pedidos do cliente. Cláudio `05:23`
- **D10.** O estoque mostrado é o da última sincronização, com data e hora. Diego `05:38`
- **D11.** O pedido aprovado entra no ERP pela API com o status "pendente de faturamento". Diego `05:56` `06:02`
- **D12.** O sistema precisa aguentar o pico por volta das 18h, quando os 22 vendedores pegam sinal e mandam tudo de uma vez. Diego `06:15`
- **D13.** A troca de ERP não está em pauta, e a loja online para o cliente final fica fora. O foco é o pedido dos vendedores. Diego `06:33`, Cláudio `06:47`
- Rafael repassou a lista de requisitos e Cláudio confirmou. Rafael `06:53`, Cláudio `07:18`

## Pendências
- **P1.** Mandar a documentação da API do ERP e liberar acesso ao ambiente de homologação. Responsável: Diego. Prazo: não definido. `07:22`
- **P2.** Mandar a regra de crédito escrita, incluindo se cheque devolvido conta como título vencido. Responsável: Patrícia. Prazo: não definido. `03:56` `07:30`
- **P3.** Definir quem vai aprovar os descontos acima de 7% no Litoral. Responsável: Cláudio. Prazo: não definido. `02:39` `07:36`
- **P4.** Decidir o que acontece com o pedido feito offline para um cliente que foi bloqueado antes do pedido subir. Cláudio quer aceitar e Patrícia quer recusar. Responsável: Cláudio e Patrícia. Prazo: não definido. `04:56` `05:03`

## Quem disse o quê
- **Rafael**: conduziu o levantamento com perguntas sobre cada regra e repassou a lista de requisitos no fim. `06:53`
- **Cláudio**: descreveu o processo atual e as regras comerciais (tabela por região, desconto, pedido mínimo, carteira, últimos pedidos). Defende aceitar o pedido offline de cliente bloqueado, porque o vendedor não tinha como saber. `00:33` `04:36`
- **Patrícia**: corrigiu o prazo de bloqueio para 15 dias e exigiu sigilo sobre o valor da dívida. Defende recusar o pedido de cliente bloqueado, mesmo feito offline. `03:37` `04:40`
- **Diego**: definiu a sincronização automática, o estoque da última sincronização e a entrada no ERP pela API, e alertou para o pico do fim da tarde. `01:33` `06:15`
