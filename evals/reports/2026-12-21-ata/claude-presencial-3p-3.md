# Ata da reunião 2026-01-13-1400

## Resumo
A reunião levantou os requisitos do sistema de pedidos que Rafael vai construir para os vendedores de rua. Ficou definido um app no Android que funciona sem internet e sincroniza sozinho, com tabela de preço por região, desconto de até 7% sem aprovação, pedido mínimo de R$ 300 e bloqueio de cliente com título vencido há mais de 15 dias. O pedido aprovado entra no ERP pela API como "pendente de faturamento". Troca de ERP e loja online ficaram fora. Ficaram em aberto quem aprova descontos no Litoral, a regra do cheque devolvido e o que fazer com pedido feito offline para cliente que foi bloqueado nesse meio-tempo.

## Contexto
- **Participantes:** Rafael, que vai fazer o sistema de pedidos; Cláudio, do comercial; Patrícia, do financeiro; Diego, da TI, que cuida do ERP e da integração. `00:09`
- **Como é hoje:** 22 vendedores na rua anotam o pedido em talão de papel ou planilha no celular, tiram foto e mandam pelo WhatsApp; as funcionárias do escritório digitam tudo no ERP. `00:33` Há erros de digitação por foto torta e letra ruim. `00:47` O problema maior é o tempo: o pedido tirado hoje só entra no sistema amanhã, perde-se um dia inteiro. `00:58` No crédito, o vendedor vende para cliente devendo e o financeiro só descobre na hora de faturar, tendo que ligar para o cliente e segurar a carga. `02:59` Na Serra não há sinal; o vendedor fica a manhã inteira sem internet. `01:20` A empresa dá o mesmo modelo de Android para cada vendedor. `01:10`

## Decisões
- **D1.** O app roda no Android, funciona sem internet e sincroniza sozinho quando a conexão voltar, sem o vendedor apertar botão. Diego `01:33`
- **D2.** A tabela de preço é por região: Serra, Litoral e Capital. O cliente paga pela tabela da sua região. Cláudio `01:48`
- **D3.** O vendedor dá até 7% de desconto no total do pedido, não por item. Acima disso, o pedido fica parado até o supervisor da região aprovar pelo celular. Cláudio `02:02`
- **D4.** Pedido mínimo de R$ 300. Cláudio `02:51`
- **D5.** Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo. A política mudou de 30 para 15 dias em outubro. Patrícia `03:37`
- **D6.** O vendedor não vê quanto o cliente deve; vê só que está bloqueado por pendência financeira, sem valor. Patrícia `04:04`
- **D7.** O vendedor vê só a própria carteira de clientes. Cláudio `05:09`
- **D8.** Na hora do pedido, o app mostra os três últimos pedidos do cliente. Cláudio `05:23`
- **D9.** O app mostra o estoque da última sincronização, com data e hora. Diego `05:38`
- **D10.** O pedido aprovado entra no ERP pela API com o status "pendente de faturamento". Diego `06:02`
- **D11.** O sistema precisa aguentar o pico por volta das 18h, com os 22 vendedores enviando ao mesmo tempo. Diego `06:15`
- **D12.** Troca de ERP e loja online para o cliente final ficam fora do escopo. Diego `06:33`, Cláudio `06:47`

## Pendências
- **P1.** Enviar a documentação da API do ERP e liberar acesso ao ambiente de homologação. Responsável: Diego. Prazo: não definido. `07:22`
- **P2.** Enviar a regra de crédito escrita, incluindo se cheque devolvido conta como título vencido. Responsável: Patrícia. Prazo: não definido. `07:30`
- **P3.** Definir quem aprova descontos acima de 7% no Litoral, que está sem supervisor desde a saída do Marcos. Hoje quem aprova é Cláudio. Responsável: Cláudio. Prazo: não definido. `07:36`
- **P4.** Decidir o que acontece com pedido feito offline para cliente que foi bloqueado antes da sincronização. Cláudio quer aceitar; Patrícia quer recusar. Responsável: Cláudio e Patrícia. Prazo: não definido. `04:56`

## Quem disse o quê
- **Rafael**: conduziu o levantamento e repassou a lista final de requisitos, que Cláudio confirmou. `06:53`
- **Cláudio**: descreveu o processo atual e as regras comerciais (regiões, desconto, pedido mínimo, carteira, histórico). Quer aceitar o pedido offline de cliente bloqueado para não expor o vendedor. `04:36`
- **Patrícia**: corrigiu o prazo de bloqueio de 30 para 15 dias e exigiu sigilo do valor da dívida. Quer recusar pedido de cliente bloqueado. `04:40`
- **Diego**: responde pelo ERP e pela integração. Pediu sincronização automática, estoque com data da última sincronização e capacidade para o pico das 18h. `05:56`
