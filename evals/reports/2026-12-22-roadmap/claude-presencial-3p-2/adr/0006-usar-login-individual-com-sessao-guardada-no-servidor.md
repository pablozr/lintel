# 0006. Usar login individual com sessão guardada no servidor

Estado: proposta  
Data: 2026-12-22

## Contexto

Esta ADR depende da resposta à PA-07: vendedores e supervisores podem se identificar por login individual? A arquitetura supôs que sim. O sistema precisa saber quem é a pessoa antes de mostrar clientes ou pedidos (RF-09). A carteira do vendedor (RN-08) e a região do supervisor (RN-04) dependem dessa identificação. Um celular perdido precisa perder o acesso ao servidor. O vendedor passa horas sem sinal, e o app precisa abrir assim mesmo.

## Decisão

Cada pessoa tem usuário e senha. A senha é guardada com Argon2id, um algoritmo próprio para senhas. A sessão é um código aleatório, registrado no PostgreSQL, que pode ser cancelado por aparelho. No Android, o código fica cifrado com uma chave do Keystore, o cofre de chaves do sistema. O primeiro login exige internet. Depois, o app abre offline com os dados daquele usuário. Sessão vencida pede novo login e mantém os pedidos pendentes no aparelho.

## Alternativas consideradas

- Keycloak ou outro provedor de identidade: É mais um serviço para operar, e nenhum requisito pede login único com outros sistemas.
- JWT de longa duração: Para cancelar o acesso de um celular perdido seria preciso manter uma lista no servidor, que já é uma sessão.

## Consequências

- O acesso de um aparelho perdido pode ser cancelado sem afetar os outros.
- Cadastro, troca de senha e bloqueio de usuário ficam por nossa conta.
- A sessão do vendedor dura mais do que a OWASP sugere, para cobrir horas sem sinal.
- Cancelar a sessão não apaga os dados de um aparelho que continua offline.

## Origem

Decisão D-06 da arquitetura.

**RF-09.** O sistema deve identificar o usuário por login antes de mostrar clientes ou pedidos.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RN-04.** Desconto acima de 7% precisa da aprovação do supervisor da região.

> Cláudio: "Pode, até sete por cento, à vontade. Passou de sete, tem que pedir pro supervisor da região aprovar."

Cláudio, reunião 2026-01-13-1400 `02:02`

**RN-08.** Cada vendedor vê só os clientes da própria carteira.

> Cláudio: "Não, só a carteira dele. Cada vendedor tem os clientes dele, não pode ver os dos outros."

Cláudio, reunião 2026-01-13-1400 `05:09`

_Gerado pelo Lintel de adrs.yaml._
