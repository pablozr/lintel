# 0009. Hospedar o servidor e o PostgreSQL em planos pagos da Render

Estado: proposta  
Data: 2026-12-22

## Contexto

O app instalável exige HTTPS, e os dados precisam de backup sem depender de alguém cuidar de um servidor. Falta o cliente confirmar o orçamento, que não foi dito na reunião. A arquitetura supõe que cabem cerca de US$ 13 por mês, mais US$ 0,30 por GB de disco (preços vistos em 22/12/2026). O banco guarda todos os dados enviados, e a plataforma recupera só os últimos 3 dias no plano mais barato.

## Decisão

O servidor e o PostgreSQL rodam em planos pagos da Render, com HTTPS e backup feitos pela plataforma. Além desse backup, há uma cópia semanal do banco guardada fora da Render e um teste de restauração. Um alerta avisa a queda do servidor, e outro, a falta de espaço em disco no banco.

## Alternativas consideradas

- Servidor virtual administrado à mão (VPS): Backup, teste de restauração e atualizações ficariam com o desenvolvedor.
- Fly.io, com região em São Paulo: A recuperação a um ponto no tempo só vem no banco a partir de US$ 38 por mês. É a troca a fazer se os dados precisarem ficar no Brasil.
- Plano gratuito da Render: O banco expira em 30 dias e não tem backup.

## Consequências

- HTTPS e backup ficam com a plataforma, sem servidor para administrar.
- O instituto passa a ter um custo mensal em dólar.
- A Render não tem região na América do Sul. Os dados ficam fora do Brasil, e cada acesso leva mais tempo.
- No plano mais barato, a recuperação a um ponto no tempo cobre só 3 dias. A cópia semanal fora da plataforma passa a ser obrigatória.

## Origem

Decisão D-09 da arquitetura.

**RNF-01.** O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-02.** O sistema deve permitir o registro da coleta no celular do próprio voluntário.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

**RF-05.** Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

_Gerado pelo Lintel de adrs.yaml._
