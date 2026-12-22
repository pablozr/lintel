# 0007. Identificar cada pessoa por login individual com sessão no PostgreSQL

Estado: proposta  
Data: 2026-12-22

## Contexto

Nenhum cliente ou pedido pode aparecer antes do login (RF-09). Cada vendedor vê só a própria carteira (RN-08), cada supervisor decide só os pedidos da própria região (RN-04), e o vendedor não pode ver quanto o cliente deve (RN-07). O login é feito com internet, mas a sessão precisa continuar valendo na rota sem sinal. Esta ADR depende da resposta da PA-07: a empresa aceita login individual para vendedores e supervisores?

## Decisão

Cada pessoa tem usuário e senha, e a senha fica no banco só como hash Argon2id, um embaralhamento que não se desfaz. O login gera um token aleatório por aparelho. A sessão fica no PostgreSQL, e o servidor pode cancelá-la. Em toda consulta, a API filtra pela carteira do vendedor ou pela região do supervisor. Para o vendedor, ela envia só o sinal de bloqueado, nunca o valor da dívida. O app mostra o aviso "bloqueado por pendência financeira".

## Alternativas consideradas

- Token JWT de longa duração: O servidor não o cancela sozinho antes de vencer. Seria preciso manter uma lista de bloqueados, e a vantagem dele se perderia.
- Serviço de login externo, como Keycloak ou Entra ID: É mais um serviço para contratar ou operar, para poucas dezenas de pessoas. Vale rever se a empresa já usar um.

## Consequências

- O valor da dívida não aparece no aparelho porque nunca chega a ele.
- Alguém da empresa precisa cadastrar pessoas e redefinir senhas.
- Cancelar o acesso de um aparelho sem sinal só faz efeito quando ele se conectar.
- A sessão precisa durar mais do que o maior período sem internet.
- Toda consulta nova da API precisa aplicar o filtro de carteira ou de região.

## Origem

Decisão D-07 da arquitetura.

**RF-05.** Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RF-09.** O sistema deve identificar o usuário por login antes de mostrar clientes ou pedidos.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-04.** Desconto acima de 7% precisa da aprovação do supervisor da região.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

**RN-07.** O vendedor não pode ver quanto o cliente deve.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RN-08.** Cada vendedor vê só os clientes da própria carteira.

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

Cláudio, reunião 2026-01-13-1400 `05:09`

_Gerado pelo Lintel de adrs.yaml._
