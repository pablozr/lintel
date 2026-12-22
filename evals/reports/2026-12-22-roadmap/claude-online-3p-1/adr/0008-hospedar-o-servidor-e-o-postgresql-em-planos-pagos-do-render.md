# 0008. Hospedar o servidor e o PostgreSQL em planos pagos do Render

Estado: aceita  
Data: 2026-12-22

## Contexto

O instituto não citou equipe técnica para cuidar de servidor e backup. O app offline só funciona com HTTPS. O PostgreSQL guarda todos os dados oficiais, inclusive as sessões. O orçamento não foi dito na reunião. A arquitetura supôs que cabem cerca de US$ 13 por mês, mais o disco do banco, pelo preço visto em 22/12/2026.

## Decisão

O servidor Node.js e o PostgreSQL rodam em planos pagos do Render. O Render fornece o HTTPS automático e a restauração do banco a um instante dos últimos dias. Uma cópia semanal com pg_dump é guardada fora do Render. A restauração é testada antes do uso real.

## Alternativas consideradas

- Máquina virtual com PostgreSQL instalado por nós: É mais barata, desde US$ 4 por mês, mas atualização, HTTPS, backup e teste de restauração ficariam por nossa conta.
- Plano grátis do Render: O servidor dorme após 15 minutos parado, e o banco expira em 30 dias.
- DigitalOcean com banco gerenciado: Atende, com 7 dias de restauração, mas a entrada custa cerca de US$ 20 por mês.

## Consequências

- Ninguém do instituto precisa cuidar de servidor, HTTPS ou atualização do banco.
- Há custo mensal em dólar, que o instituto ainda precisa confirmar.
- Os dados ficam fora do Brasil, porque o Render não tem região em São Paulo.
- No plano de entrada, a restauração alcança só 3 dias. Um erro notado depois disso depende da cópia semanal.
- Alguém precisa manter a cópia semanal fora do Render.

## Origem

Decisão D-08 da arquitetura.

**RF-03.** O sistema deve identificar, pelo login individual, o voluntário que registrou cada coleta.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

**RF-05.** Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

> Você: "Então o sistema precisa funcionar sem internet no galpão e mandar tudo quando o sinal voltar."

Você, reunião 2026-02-03-1500 `03:44`

**RNF-02.** O sistema deve permitir o registro da coleta no celular do próprio voluntário.

> Heloísa: "Usa. E eu quero que cada um tenha o seu login, pra saber quem registrou cada coleta. Já teve confusão disso."

Heloísa, reunião 2026-02-03-1500 `03:14`

_Gerado pelo Lintel de adrs.yaml._
