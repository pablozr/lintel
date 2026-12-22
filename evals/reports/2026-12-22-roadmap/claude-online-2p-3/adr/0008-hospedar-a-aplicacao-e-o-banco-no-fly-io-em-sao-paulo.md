# 0008. Hospedar a aplicação e o banco no Fly.io, em São Paulo

Estado: proposta  
Data: 2026-12-22

## Contexto

O link precisa estar na internet (RF-01), e o lembrete precisa de um processo sempre ligado (RF-07). O banco guarda toda a agenda, então perder dados deixa a clínica sem saber quem vem. Esta ADR depende de a clínica responder se há limite de orçamento e se já existe servidor ou fornecedor obrigatório. O assunto não foi discutido na reunião, e a pergunta ainda não está em requisitos. A arquitetura supôs que não há fornecedor obrigatório e não comparou preços.

## Decisão

A aplicação roda numa máquina sempre ligada do Fly.io, com o desligamento automático desativado. Os dados ficam no PostgreSQL gerenciado da mesma plataforma, no plano Basic. Os dois ficam na região de São Paulo. A plataforma cuida do certificado HTTPS e dos backups, guardados por 10 dias, com restauração a um momento escolhido.

## Alternativas consideradas

- AWS Lightsail em São Paulo: Atende, com restauração de até 7 dias, mas o certificado do domínio próprio pede criação e validação à parte. É a segunda opção.
- Servidor virtual administrado à mão: Atualização, backup e teste de restauração ficariam com quem desenvolve.
- Render ou Railway: Não têm região em São Paulo, o que deixaria os dados fora do país.
- Funções sob demanda (serverless): Não mantêm um processo sempre ligado, e o envio de lembretes precisaria de outra peça.

## Consequências

- Certificado e backup ficam com a plataforma.
- Aplicação e banco dependem do mesmo fornecedor.
- O plano de banco mais simples tem só 1 dia de backup, então é preciso contratar o Basic.
- A restauração do backup precisa ser testada antes de o sistema entrar no ar.
- É preciso ter alerta de espaço em disco no banco.

## Origem

Decisão D-08 da arquitetura.

**RF-01.** Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

Marina, reunião 2026-01-12-1000 `01:43`

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

**RNF-01.** As telas do link devem funcionar no celular.

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

Marina, reunião 2026-01-12-1000 `01:48`

_Gerado pelo Lintel de adrs.yaml._
