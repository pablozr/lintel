# 0008. Hospedar a aplicação e o banco no Render, em plano pago

Estado: aceita  
Data: 2026-12-22

## Contexto

O app offline exige HTTPS, e o instituto não tem equipe para cuidar de servidor. O PostgreSQL guarda todos os dados e as sessões. Se ele perder dados, não há outra fonte. Suposição: cabe no orçamento uma conta de cerca de US$ 13 por mês mais o disco, preço consultado em dezembro de 2026. Ninguém falou de orçamento na reunião.

## Decisão

A aplicação e o PostgreSQL rodam no Render, na mesma região, nos menores planos pagos. O HTTPS é o da plataforma. Toda semana, uma cópia extra do banco é guardada fora do Render. A aplicação tem verificação de saúde com alerta, e a publicação que falhar volta à versão anterior. O espaço em disco do banco tem alerta.

## Alternativas consideradas

- Servidor virtual (VPS) administrado à mão: A fatura pode ser menor, mas backup, atualizações e restauração ficam por conta do desenvolvedor.
- Fly.io, com servidores em São Paulo: É a escolha se os dados precisarem ficar no Brasil. No plano barato, o banco só tem backup diário, e voltar a um instante exato pede o plano de US$ 38 por mês.
- Plano gratuito do Render: O banco expira em 30 dias e não tem backup, e a aplicação hiberna após 15 minutos parada.

## Consequências

- HTTPS e recuperação do banco vêm da plataforma, sem equipe de servidor.
- O Render não tem região no Brasil. Os dados ficam fora do país, e cada acesso percorre um caminho maior.
- O plano básico permite voltar o banco só até 3 dias atrás. Por isso a cópia semanal é obrigatória.
- A restauração do banco precisa ser testada.
- A conta é em dólar e varia com o câmbio.

## Origem

Decisão D-08 da arquitetura.

**RF-05.** Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-01.** O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-02.** O sistema deve permitir o registro da coleta no celular do próprio voluntário.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

_Gerado pelo Lintel de adrs.yaml._
