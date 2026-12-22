# 0005. Autenticar cada pessoa com usuário e senha no próprio sistema

Estado: aceita  
Data: 2026-12-22

## Contexto

Heloísa quer saber quem registrou cada coleta, porque já houve confusão. Cada voluntário usa o próprio celular. Sem sinal, não dá para entrar de novo, então a sessão precisa durar. A C-01 obriga a guardar as sessões no PostgreSQL. O prazo de 30 dias foi escolha da arquitetura, não um pedido da reunião.

## Decisão

Heloísa cria um usuário por pessoa e redefine a senha quando preciso. O sistema guarda só o hash Argon2id da senha, um resumo que não permite lê-la de volta. A sessão fica no PostgreSQL e usa um cookie HttpOnly e Secure. Ela expira após 30 dias sem uso e pode ser cancelada pela coordenação. Cada registro na fila guarda seu autor e só é enviado na sessão dele. Sem login, o sistema não permite registrar.

## Alternativas consideradas

- Entrar com a conta Google ou por um provedor de login: Cria dependência de terceiro e exige que todo voluntário tenha e queira usar essa conta.
- Link de acesso enviado por e-mail: Exige um serviço de e-mail, e o link pode abrir em um navegador diferente do app.

## Consequências

- Cada coleta mostra o nome de quem a registrou, mesmo quando foi feita sem sinal.
- O voluntário não precisa de conta de terceiro nem de e-mail.
- Heloísa precisa criar os usuários e redefinir as senhas esquecidas.
- A sessão longa aumenta o risco com celular perdido. A coordenação precisa cancelar o acesso.
- Em celular compartilhado, os registros de uma pessoa esperam até ela entrar de novo.

## Origem

Decisão D-05 da arquitetura.

**RF-03.** O sistema deve identificar, pelo login individual, o voluntário que registrou cada coleta.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

**RNF-02.** O sistema deve permitir o registro da coleta no celular do próprio voluntário.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

_Gerado pelo Lintel de adrs.yaml._
