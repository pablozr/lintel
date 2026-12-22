# Arquitetura do sistema do Instituto Mesa Farta

## Visão geral

O sistema é um servidor web e um PostgreSQL. O voluntário usa um app web no próprio celular, que salva sem internet e envia depois. Heloísa usa um painel no navegador, servido pelo mesmo servidor.

A única parte fora do comum é a fila no celular. Ela existe porque o sinal some no galpão (RNF-01).

## Como uma doação atravessa o sistema

1. **Coleta.** O voluntário escolhe o parceiro e a categoria e informa as caixas. O app cria um ID único e salva no celular.
2. **Envio.** Com sinal e o app aberto, a fila segue para o servidor. Se a resposta se perder, o app reenvia e o PostgreSQL ignora a repetição.
3. **Chegada.** No galpão, mesmo sem sinal, o voluntário lança o peso por categoria. Até lá, o peso aparece como pendente.
4. **Separação.** Ele informa a validade e os quilos de cada data. Cada data vira um lote. Exemplo: 30 kg de laticínio viram 20 kg para 20/03 e 10 kg para 25/03.
5. **Aviso.** Em 18/03, o lote de 20/03 aparece na primeira tela, se ainda tiver saldo.
6. **Divisão.** O servidor sugere os quilos por entidade, em proporção às pessoas atendidas. Heloísa ajusta e fecha.
7. **Retirada.** Na terça ou na quinta, com internet, o servidor confere o cadastro e indica primeiro o lote que vence antes. Depois baixa o estoque.
8. **Relatório.** Heloísa escolhe o mês e o doador e baixa o PDF.

O descarte segue o mesmo caminho da pesagem: funciona sem sinal e exige peso e motivo.

## O que cada decisão resolve

- **D-01, servidor único:** as regras ficam em um lugar só, e nenhum celular desatualizado as contorna. [Martin Fowler](https://martinfowler.com/bliki/MonolithFirst.html) recomenda começar assim, e a [Shopify](https://shopify.engineering/shopify-monolith) relata o uso em produção.
- **D-02, app web instalável:** o mesmo app serve para Android e iPhone, sem loja. O [service worker](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation), um script que o navegador mantém no aparelho, abre as telas sem rede. Os registros ficam no [localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API), que guarda textos simples.
- **D-03, ID único e reenvio:** cada registro aparece uma vez só. A repetição é barrada pelo [ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html) do PostgreSQL. A [Stripe](https://docs.stripe.com/api/idempotent_requests) usa a mesma ideia de chave gerada por quem envia.
- **D-04, estoque por lote:** permite aviso, ordem de saída e soma por doador. O [bloqueio de linha](https://www.postgresql.org/docs/current/explicit-locking.html) impede que duas baixas usem o mesmo saldo.
- **D-05, login próprio:** dá um nome a cada registro. Segue a [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) para guardar senhas. A sessão é mais longa que o sugerido por ela, porque falta sinal para entrar de novo.
- **D-06, aviso na tela:** é uma consulta com [datas do PostgreSQL](https://www.postgresql.org/docs/current/functions-datetime.html), sem tarefa agendada.
- **D-07, PDF na hora:** o [PDFKit](https://pdfkit.org/docs/getting_started.html) desenha o relatório sem precisar de um navegador no servidor.
- **D-08, hospedagem gerenciada:** o Render cuida de [HTTPS](https://render.com/docs/tls) e [backup](https://render.com/docs/postgresql-backups). A entrada custa cerca de US$ 13 por mês, mais disco, pelos [preços](https://render.com/pricing) vistos em 22/12/2026.

As alternativas descartadas e as demais fontes estão em `decisoes.yaml`.

## Onde pode quebrar

- **Fila no celular:** o que não foi enviado se perde com o aparelho. O app mostra quantos registros faltam enviar. No iPhone, instalar na tela de início é obrigatório, porque o [Safari](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) pode apagar dados de sites sem uso.
- **Servidor:** se cair, param o login, a retirada e o painel. Os registros do galpão seguem na fila.
- **PostgreSQL:** concentra os dados. A restauração alcança 3 dias no plano de entrada, por isso há uma cópia semanal fora do Render.

## Suposições que mudam o desenho

- **PA-07:** cada parceiro é pesado separado. Sem isso, não há quilos por doador e o relatório não sai.
- **PA-06:** o aviso na tela basta. Se precisar chegar por mensagem, entram uma tarefa diária e um serviço de envio.
- **PA-19:** a retirada acontece com internet. Offline, o bloqueio de cadastro vencido usaria dados antigos.
- **PA-14 e PA-15:** o estoque é por lote, e a separação ocorre na chegada.
- **PA-01:** hortifruti fica sem validade e sem aviso. É a maior parte do que chega, então o desperdício dele ainda não está resolvido.

## O que ficou de fora

- Portal de doadores, rota da Kombi, escala de voluntários e doação em dinheiro, descartados ou adiados na reunião.
- Consulta do estoque pelas entidades (PA-03), ainda sem resposta.
- Arquivos dos documentos da entidade. O sistema registra só a data da renovação, até a PA-10 ser respondida.
- Mensagem automática por WhatsApp, e-mail ou notificação.
