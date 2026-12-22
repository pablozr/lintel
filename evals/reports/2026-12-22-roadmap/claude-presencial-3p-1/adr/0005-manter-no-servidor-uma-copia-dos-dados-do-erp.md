# 0005. Manter no servidor uma cópia dos dados do ERP

Estado: aceita  
Data: 2026-12-22

## Contexto

O app precisa de clientes, carteiras, preços por região, estoque, bloqueios e últimos pedidos, e a origem desses dados é o ERP. No fim da tarde, os 22 aparelhos se conectam quase ao mesmo tempo, e o ERP pode estar fora do ar. Cliente com título vencido há mais de 15 dias fica bloqueado (RN-06). Patrícia ainda vai enviar a regra do cheque devolvido (PA-03). Suposição: a API do ERP permite ler esses dados. Suposição (PA-09): sem internet, o app pode decidir o bloqueio pelos dados da última sincronização.

## Decisão

Uma tarefa de fundo copia do ERP para o PostgreSQL, de tempos em tempos, clientes, carteiras, preços, estoque, títulos e pedidos anteriores. O intervalo da cópia é um ajuste de configuração, porque o valor não foi definido. O servidor calcula o bloqueio a partir dos títulos: 16 dias de atraso bloqueiam, 15 não. Cheque devolvido fica fora do cálculo até a regra escrita chegar. Na sincronização, o app baixa o retrato completo da carteira do vendedor e guarda a data e a hora, que aparecem junto do estoque.

## Alternativas consideradas

- Consultar o ERP a cada sincronização: No pico, os 22 aparelhos dependeriam ao mesmo tempo da resposta do ERP, e uma queda dele pararia todos.
- Enviar ao app só o que mudou desde a última vez: Gasta menos dados, mas exige controlar versões e exclusões. Só compensa se o retrato completo ficar pesado, o que deve ser medido com dados reais.

## Consequências

- A sincronização funciona mesmo com o ERP fora do ar.
- O cálculo do bloqueio fica em um só lugar, o servidor.
- A hora mostrada é a da sincronização, e a cópia do ERP pode ser um pouco mais antiga do que ela.
- Um pagamento feito hoje só desbloqueia o cliente depois da próxima cópia e da próxima sincronização.
- Cada sincronização baixa a carteira inteira de novo, e o tamanho dela precisa ser medido com dados reais.

## Origem

Decisão D-05 da arquitetura.

**RF-05.** Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RF-06.** Quando o vendedor for fazer um pedido, o sistema deve mostrar os três últimos pedidos do cliente.

> Cláudio: "Ajuda muito. Os três últimos pedidos do cliente já resolvem. O vendedor olha e fala: "Ó, da última vez o senhor levou dez caixas de óleo, vai querer de novo?""

Cláudio, reunião 2026-01-13-1400 `05:23`

**RF-07.** O sistema deve mostrar ao vendedor o estoque da última sincronização, com a data e a hora dela.

> Diego: "Precisa, mas sem internet não tem como ser em tempo real. Então mostra o estoque da última sincronização, com a data e a hora, pro vendedor saber que pode estar desatualizado."

Diego, reunião 2026-01-13-1400 `05:38`

**RF-11.** Enquanto o aparelho estiver sem internet, o sistema deve verificar o bloqueio do cliente pelos dados da última sincronização.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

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
