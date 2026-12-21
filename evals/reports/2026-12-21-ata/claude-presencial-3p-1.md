# Ata da reunião 2026-01-13-1400

## Resumo
A reunião levantou os requisitos do novo sistema de pedidos para os vendedores de rua. Ficou decidido um app Android que funciona sem internet e sincroniza sozinho, com tabela de preço por região, desconto de até 7% sem aprovação, pedido mínimo de R$ 300 e bloqueio de cliente com título vencido há mais de 15 dias. O vendedor só vê a própria carteira, não vê o valor da dívida e o pedido entra no ERP como "pendente de faturamento". Troca de ERP e loja online ficaram fora do escopo. Ficaram para depois quem aprova descontos no Litoral, a regra do cheque devolvido e o que fazer com pedido offline de cliente bloqueado nesse meio-tempo.

## Contexto
- **Participantes:** Rafael, que vai fazer o sistema de pedidos; Cláudio, do comercial; Patrícia, do financeiro; Diego, da TI, que cuida do ERP e da integração.
- **Como é hoje:** os 22 vendedores anotam o pedido em talão de papel ou planilha no celular, tiram foto e mandam pelo WhatsApp; o escritório digita tudo no ERP. `00:33` A digitação tem erros por foto torta e letra ruim. `00:47` O pedido tirado hoje só entra no sistema no dia seguinte. `00:58` No crédito, o vendedor vende para cliente devedor e o financeiro só descobre na hora de faturar, tendo que ligar para o cliente e segurar a carga. `02:59`

## Decisões
- **D1.** App no Android, o mesmo modelo que a empresa dá a cada vendedor. Diego `01:10`
- **D2.** O pedido é feito sem internet e sobe sozinho quando o sinal voltar, sem o vendedor apertar botão. Diego `01:33`
- **D3.** Preço por tabela da região do cliente: Serra, Litoral e Capital. Cláudio `01:48`
- **D4.** O vendedor dá até 7% de desconto no total do pedido; acima disso, o supervisor da região aprova pelo celular e o pedido fica parado até a aprovação. Cláudio `02:02` `02:15` `02:22`
- **D5.** Pedido mínimo de R$ 300. Cláudio `02:51`
- **D6.** Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo (a política mudou de 30 para 15 dias em outubro). Patrícia `03:37`
- **D7.** O vendedor não vê quanto o cliente deve; só vê que está bloqueado por pendência financeira. Patrícia `04:04`
- **D8.** O vendedor só vê os clientes da própria carteira. Cláudio `05:09`
- **D9.** O pedido mostra os três últimos pedidos do cliente. Cláudio `05:23`
- **D10.** O estoque mostrado é o da última sincronização, com data e hora. Diego `05:38`
- **D11.** O pedido aprovado entra no ERP pela API com status "pendente de faturamento". Diego `06:02`
- **D12.** O sistema precisa aguentar o pico por volta das 18h, com os 22 vendedores sincronizando ao mesmo tempo. Diego `06:15`
- **D13.** Troca de ERP não está em pauta. Diego `06:33`
- **D14.** Loja online para o cliente final fica fora; primeiro o pedido dos vendedores. Cláudio `06:47`

## Pendências
- **P1.** Enviar a documentação da API do ERP e liberar acesso ao ambiente de homologação. Responsável: Diego. Prazo: não definido. `07:22`
- **P2.** Escrever a regra de crédito, incluindo se cheque devolvido conta como título vencido. Responsável: Patrícia. Prazo: não definido. `03:56` `07:30`
- **P3.** Definir quem aprova descontos acima de 7% no Litoral, que está sem supervisor desde a saída do Marcos (hoje é o Cláudio). Responsável: Cláudio. Prazo: não definido. `02:39` `07:36`
- **P4.** Decidir se o pedido feito offline entra quando o cliente foi bloqueado nesse meio-tempo. Responsável: Cláudio e Patrícia. Prazo: não definido. `04:56`

## Quem disse o quê
- **Rafael**: conduziu o levantamento, registrou a divergência sobre o pedido offline como pergunta em aberto e repassou o escopo no fim. `04:56` `06:53`
- **Cláudio**: descreveu o processo atual e as regras comerciais (tabela, desconto, pedido mínimo, carteira); defendeu aceitar o pedido offline de cliente bloqueado porque o vendedor não tinha como saber. `00:33` `04:36`
- **Patrícia**: corrigiu o prazo de bloqueio de 30 para 15 dias, exigiu sigilo do valor da dívida e defendeu recusar pedido de cliente bloqueado. `03:26` `04:04` `04:40`
- **Diego**: definiu a sincronização automática, o estoque da última sincronização, a integração pela API do ERP e o pico de volume; tirou a troca de ERP de pauta. `01:33` `05:38` `06:02` `06:33`
