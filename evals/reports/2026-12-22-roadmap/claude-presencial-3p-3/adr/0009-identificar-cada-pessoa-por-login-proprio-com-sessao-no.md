# 0009. Identificar cada pessoa por login próprio com sessão no PostgreSQL

Estado: proposta  
Data: 2026-12-22

## Contexto

Esta ADR depende da resposta à PA-07. Vendedores e supervisores podem se identificar por login individual? A arquitetura supõe que sim, com internet no primeiro acesso. Nenhum cliente ou pedido pode aparecer antes do login (RF-09). Cada vendedor vê só a própria carteira (RN-08) e não pode ver quanto o cliente deve (RN-07). Ele vê apenas que há bloqueio por pendência financeira (RF-05). Um aparelho pode ser perdido, e o acesso dele à API precisa ser cortado.

## Decisão

Cada pessoa entra com usuário e senha próprios. A senha é guardada com Argon2id. A sessão é um código aleatório, conferido no PostgreSQL a cada chamada. Apagar a sessão corta o acesso à API. O primeiro acesso exige internet. Depois, a sessão vale também sem internet. A API só envia ao aparelho a carteira do vendedor identificado. Do bloqueio, a API envia só sim ou não. O valor da dívida nunca sai do servidor.

## Alternativas consideradas

- Firebase Authentication: Traz um serviço de fora para poucas dezenas de pessoas, e cortar o acesso na hora exigiria consultar o servidor do mesmo jeito.
- Keycloak: É mais um servidor para operar, com banco próprio.

## Consequências

- Nenhuma tela do app pode mostrar o valor da dívida, porque ele não chega ao aparelho.
- A TI precisa criar usuários e trocar senhas esquecidas.
- A sessão dura mais que o recomendado para sites, porque o vendedor passa horas sem internet.
- Encerrar a sessão no servidor não apaga a carteira já copiada no aparelho.
- É obrigatório testar que um vendedor não recebe cliente de outra carteira e que nenhuma resposta da API ao aparelho traz o valor da dívida.

## Origem

Decisão D-09 da arquitetura.

**RF-05.** Enquanto o cliente estiver bloqueado, o sistema deve mostrar ao vendedor que há bloqueio por pendência financeira.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RF-09.** O sistema deve identificar o usuário por login antes de mostrar clientes ou pedidos.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-07.** O vendedor não pode ver quanto o cliente deve.

> Patrícia: "Outra coisa importante: o vendedor não pode ver quanto o cliente deve. Isso é sigiloso. Ele só pode ver que o cliente tá bloqueado por pendência financeira, sem valor nenhum."

Patrícia, reunião 2026-01-13-1400 `04:04`

**RN-08.** Cada vendedor vê só os clientes da própria carteira.

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

Cláudio, reunião 2026-01-13-1400 `05:09`

_Gerado pelo Lintel de adrs.yaml._
