# 0008. Hospedar a aplicação e o banco no Amazon Lightsail, em São Paulo

Estado: aceita  
Data: 2026-12-22

## Contexto

Não foi citada equipe de infraestrutura, então backup e certificado HTTPS precisam ficar com o provedor. A rotina de lembretes exige um processo sempre ligado (RF-07). O orçamento da clínica não foi informado. Os menores planos publicados somam US$ 22 por mês, US$ 7 do contêiner e US$ 15 do banco, sem confirmação do preço em São Paulo. A documentação lida não confirma a extensão btree_gist, de que a trava de horários depende.

## Decisão

A aplicação roda num contêiner do Amazon Lightsail, com o PostgreSQL gerenciado do mesmo serviço. Os dois ficam na região de São Paulo. O primeiro passo da construção é rodar "CREATE EXTENSION btree_gist;" num banco do Lightsail. Se o teste falhar, o plano B é o Fly.io com PostgreSQL gerenciado em São Paulo.

## Alternativas consideradas

- Fly.io com PostgreSQL gerenciado em São Paulo: Atende e confirma a extensão btree_gist, mas o banco custa a partir de US$ 38 por mês. É o plano B se o teste no Lightsail falhar.
- Render, Railway ou DigitalOcean: Não listam região em São Paulo.
- Servidor virtual administrado à mão: Backup, atualização e recuperação virariam tarefa de alguém que o projeto não tem.
- Funções sem servidor: Não mantêm um processo ligado, e a rotina de lembretes precisaria de outra peça.

## Consequências

- O provedor cuida do backup e do certificado HTTPS.
- O banco volta a qualquer ponto dos últimos 7 dias, em passos de 5 minutos.
- Restaurar cria um banco novo, e alguém precisa apontar a aplicação para ele.
- É obrigatório testar a restauração antes de abrir o link e fazer uma cópia manual antes de cada mudança de estrutura do banco.
- A página lida oferece PostgreSQL até a versão 16, então o código não pode depender de versão mais nova.
- Se o teste da extensão falhar, uma nova ADR registra a mudança para o Fly.io.

## Origem

Decisão D-08 da arquitetura.

**RF-01.** Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

Marina, reunião 2026-01-12-1000 `01:43`

**RF-07.** Quando chegar o dia anterior a uma sessão marcada, o sistema deve enviar um lembrete ao paciente pelo WhatsApp, sem ação da recepção.

> Marina: "A Joana manda mensagem na véspera, quando dá tempo. Eu queria que o sistema mandasse sozinho, pelo WhatsApp, no dia anterior. E que a pessoa pudesse responder ali mesmo: confirmo ou cancelo."

Marina, reunião 2026-01-12-1000 `04:32`

_Gerado pelo Lintel de adrs.yaml._
