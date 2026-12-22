# 0003. Identificar cada pedido por um código único criado no aparelho

Estado: aceita  
Data: 2026-12-22

## Contexto

Quando a resposta da API se perde no caminho, o app reenvia o pedido. Os 22 vendedores enviam ao mesmo tempo no fim da tarde, e nenhum pedido pode se perder ou repetir (RNF-02). O aparelho trabalha com dados da última sincronização, que podem estar velhos quando o pedido sobe. Cláudio e Patrícia ainda não decidiram o que fazer com o pedido de um cliente bloqueado antes do envio (PA-01). A retenção descrita abaixo é provisória e preserva o pedido até essa resposta. Suposição (PA-04): o mínimo de R$ 300 vale depois do desconto. Suposição: vale o preço da tabela que estava no aparelho quando o pedido foi feito.

## Decisão

O app dá um UUID, código que não se repete, a cada pedido, e o mantém em todos os reenvios. A API grava o pedido com esse código em uma coluna única do PostgreSQL. Se o mesmo pedido chegar de novo, ela responde sucesso sem criar outro. O pedido leva a versão da tabela de preço usada, e a API guarda as versões das tabelas. A API confere de novo o preço, o mínimo, o desconto, o bloqueio e a carteira. O desconto é calculado sobre o total do pedido, em centavos inteiros: 7% passa e 7,01% fica parado. Se o cliente foi bloqueado antes de o pedido subir, a API recebe o pedido e o deixa retido, fora do ERP, até a empresa decidir a regra.

## Alternativas consideradas

- A API cria o código quando recebe o pedido: O reenvio depois de uma resposta perdida viraria um segundo pedido.
- Procurar repetição por cliente, produtos e horário: Dois pedidos iguais e legítimos seriam tratados como um só.

## Consequências

- Reenviar um pedido é seguro, mesmo com os 22 aparelhos ao mesmo tempo.
- Um pedido montado sem sinal pode ser retido depois do envio, e o vendedor só descobre na sincronização.
- A API precisa guardar as versões antigas das tabelas de preço.
- As regras do pedido existem no app e na API, e as duas precisam dar o mesmo resultado.
- A resposta da PA-01 define o destino dos pedidos retidos, e a da PA-04 pode mudar o cálculo do mínimo.

## Origem

Decisão D-03 da arquitetura.

**RNF-02.** O sistema deve receber os pedidos dos 22 vendedores enviados ao mesmo tempo.

> Diego: "O pico é no fim da tarde, umas seis horas, quando todo mundo pega sinal voltando pra casa. Os vinte e dois vendedores mandando tudo de uma vez. Tem que aguentar isso."

Diego, reunião 2026-01-13-1400 `06:15`

**RF-02.** Quando a conexão voltar, o sistema deve enviar os pedidos gravados no aparelho sem ação do vendedor.

> Diego: "E quando pegar sinal, sobe sozinho. Sem o vendedor ter que lembrar de apertar botão, porque ele não vai lembrar."

Diego, reunião 2026-01-13-1400 `01:33`

**RN-01.** O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

Cláudio, reunião 2026-01-13-1400 `01:48`

**RN-02.** O vendedor pode dar até 7% de desconto sem aprovação.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

**RN-03.** O limite de 7% de desconto vale para o total do pedido, não para cada item.

> Cláudio: "É, sete no total do pedido."

Cláudio, reunião 2026-01-13-1400 `02:15`

**RN-05.** O valor mínimo do pedido é de R$ 300.

> Cláudio: "Trezentos reais. Abaixo disso não compensa mandar o caminhão."

Cláudio, reunião 2026-01-13-1400 `02:51`

**RN-06.** Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

Patrícia, reunião 2026-01-13-1400 `03:37`

_Gerado pelo Lintel de adrs.yaml._
