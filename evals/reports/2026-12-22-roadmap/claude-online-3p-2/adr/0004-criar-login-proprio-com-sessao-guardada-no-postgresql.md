# 0004. Criar login próprio com sessão guardada no PostgreSQL

Estado: aceita  
Data: 2026-12-22

## Contexto

Heloísa quer um login por pessoa, para saber quem registrou cada coleta (RF-03). Quem não entrou com o seu login não pode registrar. O voluntário usa o app sem sinal, então a sessão não pode vencer a toda hora. Suposição: a sessão dura 30 dias sem uso. A PA-02, sobre quem ajusta a divisão nas férias de Heloísa, segue aberta. Mais de uma pessoa pode ter o perfil de coordenação, então a resposta não muda o sistema.

## Decisão

A coordenação cria uma conta por pessoa, com perfil de voluntário ou de coordenação. A senha é guardada com o hash Argon2id. A sessão fica no PostgreSQL e é identificada por um cookie que o JavaScript não lê (HttpOnly). Ela vence após 30 dias sem uso, e a coordenação pode encerrá-la antes. Sem sinal, o app usa a identidade de quem já entrou, e cada registro da fila pertence a essa pessoa.

## Alternativas consideradas

- Entrar com a conta Google: Exige que todo voluntário tenha essa conta, e o app ainda precisa criar a própria sessão.
- Token assinado (JWT) guardado no navegador: Cortar o acesso exigiria uma lista de bloqueio, e um script malicioso na página poderia ler o token.

## Consequências

- O instituto vê quem registrou cada coleta e pode cortar o acesso de quem sai.
- A sessão de 30 dias é bem mais longa que os exemplos da OWASP. Um celular perdido fica com acesso até a coordenação encerrar a sessão.
- Se a sessão vencer sem sinal, os registros continuam na fila e só saem quando a mesma pessoa entrar de novo.
- A coordenação precisa redefinir as senhas esquecidas, porque não há envio de e-mail.

## Origem

Decisão D-04 da arquitetura.

**RF-03.** O sistema deve identificar, pelo login individual, o voluntário que registrou cada coleta.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

**RF-10.** Enquanto a divisão não estiver fechada, o sistema deve permitir que Heloísa ajuste as quantidades sugeridas.

> Você: "A sugestão é proporcional e você ajusta antes de fechar."

Você, reunião 2026-02-03-1500 `05:29`

_Gerado pelo Lintel de adrs.yaml._
