# Arquitetura: Instituto Mesa Farta

## Visão geral

O sistema é uma aplicação web e um banco PostgreSQL. O voluntário instala o app web na tela inicial do celular. A coordenação usa o mesmo app no navegador.

A única parte incomum é a fila no celular. O sinal some no fundo do galpão, então cada registro é salvo primeiro no aparelho e enviado depois.

## Como uma doação atravessa o sistema

1. **Coleta.** O voluntário, já com o seu login, marca parceiro, categoria e caixas. O app salva na fila do aparelho e envia quando há sinal.
2. **Peso.** No galpão, ele lança os quilos de cada categoria. Até lá, a coleta aparece com peso pendente.
3. **Separação.** Ele anota a validade e os quilos de cada parte. Cada parte vira um lote.
4. **Envio.** Com sinal e o app aberto, a fila segue em ordem. O servidor reconhece o identificador de cada registro e grava uma vez só.
5. **Aviso.** Dois dias antes do vencimento, o lote com saldo aparece na tela inicial.
6. **Divisão.** O sistema sugere os quilos de cada categoria pelo número de pessoas atendidas. Heloísa ajusta e fecha.
7. **Retirada.** Às terças e quintas, com sinal, o servidor confere o cadastro da entidade e o saldo. Depois dá baixa, começando pelo lote que vence primeiro.
8. **Relatório.** A coordenação escolhe o mês e o doador e baixa o PDF.

O descarte segue o caminho da fila, com peso e motivo, e dá baixa no lote.

## O que cada decisão resolve

| Decisão | O que resolve |
| --- | --- |
| **D-01** App web instalado | Funciona no celular do voluntário, sem loja e sem sinal |
| **D-02** Fila no celular | Nada se perde ao fechar o app, e o reenvio não duplica |
| **D-03** Uma aplicação e um PostgreSQL | Todas as regras num lugar só, para um desenvolvedor manter |
| **D-04** Login próprio | Mostra quem registrou cada coleta e permite cortar o acesso |
| **D-05** Estoque por lote | Sustenta o aviso, a ordem de saída e a baixa |
| **D-06** Aviso ao abrir o app | Mostra o que vence em dois dias, sem rotina agendada |
| **D-07** PDF na hora | Entrega um arquivo por doador, só com os dados dele |
| **D-08** Render, plano pago | Oferece HTTPS e recuperação do banco sem equipe de servidor |

As alternativas descartadas e os custos de cada escolha estão em `decisoes.yaml`.

## Pontos de falha

- **Registros a enviar:** até o envio, o celular tem a única cópia. O app mostra quantos faltam e não deixa sair da conta com itens pendentes.
- **Aplicação web:** se parar, não há retirada nem relatório. Os registros do galpão continuam no celular.
- **PostgreSQL:** guarda tudo. A plataforma permite voltar até 3 dias, e uma cópia semanal fica fora dela. A restauração precisa ser testada.

## Suposições que podem mudar o desenho

- **Retirada com sinal (PA-19).** Se precisar funcionar offline, o bloqueio de cadastro vencido e o saldo usarão dados antigos do celular. A D-05 muda.
- **Lote por validade (PA-14).** Quem separa informa os quilos de cada validade.
- **Hortifruti sem data (PA-01).** Vira lote sem validade, sem aviso, e sai pela ordem de chegada. É a maior parte do que chega, então boa parte do estoque fica sem aviso.
- **Peso por parceiro (PA-07).** Sem pesar cada parceiro separado, o relatório por doador não fecha.
- **Aviso na tela (PA-06).** Notificação ou mensagem acrescenta uma peça.
- **Cadastro da entidade (PA-10, PA-11).** Vence um ano depois da última renovação. Com ele vencido, a entidade fica fora da sugestão. O sistema registra que a documentação foi apresentada, sem guardar os arquivos.
- **Divisão por categoria (PA-16).** Cada entidade recebe a sua parte de cada categoria.

## O que ficou de fora

- Rota da Kombi, escala de voluntários, doação em dinheiro e portal do doador, por decisão da reunião.
- Consulta do estoque pelas entidades, que segue em aberto (PA-03).
- Notificação, e-mail e WhatsApp.
- Edição do mesmo registro sem sinal em vários celulares.

## Fontes

- **App e fila:** [Service workers](https://web.dev/learn/pwa/service-workers), [instalação](https://web.dev/learn/pwa/installation), [regra de 7 dias do Safari](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/), [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB), [suporte a Background Sync](https://caniuse.com/background-sync), [ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html), [chaves de idempotência](https://brandur.org/idempotency-keys).
- **Aplicação e estoque:** [Microservice Premium](https://martinfowler.com/bliki/MicroservicePremium.html), [contraponto ao monólito](https://martinfowler.com/articles/dont-start-monolith.html), [lançamentos de estoque](https://learn.microsoft.com/en-us/dynamics365/business-central/design-details-inventory-posting), [travas no PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html), [vence primeiro, sai primeiro](https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/inventory/shipping_receiving/removal_strategies/fefo.html).
- **Login, aviso e PDF:** [sessões, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), [senhas, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [Web Push no iPhone](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [tabelas no PDFKit](https://pdfkit.org/docs/table.html).
- **Hospedagem:** [backups do Render](https://render.com/docs/postgresql-backups), [preços do Render](https://render.com/pricing), [regiões do Render](https://render.com/docs/regions), [regiões do Fly.io](https://docs.fly.io/reference/regions).
