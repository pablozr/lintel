# 0008. Hospedar a aplicação, os lembretes e o banco no Render, em Frankfurt

Estado: proposta  
Data: 2026-12-22

## Contexto

Os requisitos não citam equipe de operação, hospedagem nem orçamento. O link e as respostas do WhatsApp precisam de uma aplicação sempre ligada (RF-01, RF-08, RF-09). Os lembretes precisam de tarefa agendada (RF-07). Um horário ligado a uma pessoa e a uma clínica pode revelar dado de saúde, que a LGPD trata como sensível. A ANPD reconhece a União Europeia como adequada para receber dados pessoais. Esta ADR depende de a clínica aceitar os dados fora do Brasil e o custo mensal. Nenhum dos dois foi perguntado na reunião.

## Decisão

A aplicação, a tarefa de lembretes e o PostgreSQL gerenciado rodam no Render, na região de Frankfurt, em planos pagos. O preço de lista visto em 22/12/2026 parte de US$ 14 por mês, mais US$ 0,30 por GB de disco, sem impostos nem mensagens.

## Alternativas consideradas

- Fly.io em São Paulo: Mantém os dados no Brasil, mas o banco com restauração a um ponto no tempo parte de US$ 38 por mês. É a troca a fazer se os dados tiverem de ficar no país.
- Servidor próprio (VPS) configurado à mão: Atualização, backup e monitoramento ficariam com o desenvolvedor.
- AWS Lightsail em São Paulo: O banco é gerenciado, mas HTTPS, agendador e atualizações do servidor ficam por conta do projeto.

## Consequências

- HTTPS, tarefa agendada, backup e restauração a um ponto no tempo vêm prontos.
- Os planos pagos evitam que a aplicação durma e atrase o link e as respostas do WhatsApp.
- A distância até a Europa deixa cada tela um pouco mais lenta. O tempo não foi medido e deve ser conferido a partir do Brasil, num celular comum.
- O aviso de privacidade precisa informar que os dados ficam fora do país.
- A restauração no plano básico alcança só os últimos 3 dias. Ela precisa ser testada antes de abrir aos pacientes.
- É preciso configurar alerta de queda da aplicação e alerta de disco do banco.

## Origem

Decisão D-08 da arquitetura.

**RF-01.** Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

Marina, reunião 2026-01-12-1000 `01:43`

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-08.** Quando o paciente responder ao lembrete que confirma, o sistema deve registrar a sessão como confirmada.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RF-09.** Quando o paciente responder ao lembrete que cancela, o sistema deve cancelar a sessão.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

_Gerado pelo Lintel de adrs.yaml._
