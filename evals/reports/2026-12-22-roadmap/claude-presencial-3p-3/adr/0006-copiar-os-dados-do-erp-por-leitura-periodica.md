# 0006. Copiar os dados do ERP por leitura periódica

Estado: proposta  
Data: 2026-12-22

## Contexto

Esta ADR depende de uma resposta do Diego, da TI. A API do ERP permite ler clientes, carteiras, preços por região, estoque, títulos e últimos pedidos? Na reunião só se confirmou que ela recebe pedidos. Se ela não permitir a leitura, a decisão precisa mudar. O app mostra bloqueio, últimos pedidos, estoque com data e hora e preço da região (RF-05, RF-06, RF-07, RN-01). Esses dados estão no ERP, e os aparelhos precisam sincronizar mesmo quando ele está fora do ar. O bloqueio vale para título vencido há mais de 15 dias (RN-06). A regra do cheque devolvido e dos casos negociados ainda não foi enviada (PA-03).

## Decisão

Uma tarefa lê do ERP, em intervalo configurável, clientes, carteiras, preços por região, estoque, títulos e últimos pedidos. Ela atualiza a cópia desses dados no PostgreSQL, e os aparelhos sincronizam com essa cópia. Uma leitura que falha não substitui nada. Vale a última cópia completa, e um alerta avisa a TI. O servidor guarda a hora da última leitura completa.

## Alternativas consideradas

- Consultar o ERP a cada sincronização de aparelho: Os 22 aparelhos consultariam o ERP juntos no pico, e uma queda dele pararia a sincronização.
- O ERP avisar cada mudança (webhook): Não sabemos se o ERP faz isso, e um aviso perdido deixaria a cópia errada.

## Consequências

- O aparelho sincroniza mesmo com o ERP fora do ar.
- A cópia pode estar atrasada em até um intervalo de leitura, ou mais se a leitura falhar.
- O app precisa mostrar a hora da sincronização e, se a leitura do ERP estiver atrasada, também a hora dela.
- A leitura precisa ser provada na homologação do ERP antes de construir o que depende dela.

## Origem

Decisão D-06 da arquitetura.

**RF-05.** Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RF-06.** Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

Cláudio, reunião 2026-01-13-1400 `05:23`

**RF-07.** O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

Diego, reunião 2026-01-13-1400 `05:38`

**RN-01.** O preço do pedido segue a tabela da região do cliente, que pode ser Serra, Litoral ou Capital.

> Cláudio: "Não, é por região. A gente tem três: Serra, Litoral e Capital. O frete muda, então o preço muda. O cliente da Serra paga pela tabela da Serra."

Cláudio, reunião 2026-01-13-1400 `01:48`

**RN-06.** Cliente com título vencido há mais de 15 dias fica bloqueado para pedido novo.

> Patrícia: "Então: título vencido há mais de quinze dias, o cliente fica bloqueado pra pedido novo. Quinze, não trinta."

Patrícia, reunião 2026-01-13-1400 `03:37`

**RN-08.** Cada vendedor vê só os clientes da própria carteira.

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

Cláudio, reunião 2026-01-13-1400 `05:09`

_Gerado pelo Lintel de adrs.yaml._
