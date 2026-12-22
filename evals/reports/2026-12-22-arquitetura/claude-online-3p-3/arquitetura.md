# Arquitetura do sistema do Instituto Mesa Farta

## Visão geral

O sistema tem três partes: um app web instalado no celular do voluntário, um painel para a coordenação e um servidor com PostgreSQL. O app grava primeiro no celular e envia depois, porque o sinal some no galpão. O painel trabalha sempre com internet, porque a divisão e a retirada precisam do estoque atual.

O app e o painel saem do mesmo servidor. O diagrama está em `diagrama.mmd`, e o detalhe de cada escolha, em `decisoes.yaml`.

## Como uma doação atravessa o sistema

1. **Coleta.** No parceiro, o voluntário marca o parceiro, a categoria e o número de caixas. O app confere os campos e grava no celular com um identificador único.
2. **Chegada.** No galpão, sem sinal, ele lança o peso de cada categoria daquela coleta. O peso entra na mesma fila.
3. **Separação.** Ele informa a validade e quantos quilos têm aquela data. Cada validade vira um lote.
4. **Envio.** Quando o sinal volta e o app está aberto, a fila sobe em ordem. O servidor ignora o que já recebeu, e cada registro aparece uma vez.
5. **Aviso.** Faltando dois dias para vencer, o lote com saldo aparece na primeira tela.
6. **Divisão.** O servidor sugere os quilos de cada categoria pelo número de pessoas atendidas. A coordenação ajusta e fecha.
7. **Retirada.** Na terça ou na quinta, o servidor confere o cadastro da entidade, indica o lote que vence primeiro e dá baixa.
8. **Relatório.** A coordenação escolhe o mês e o doador, e o servidor gera o PDF.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| **D-01** App web instalável | Registrar sem sinal, no Android e no iPhone, sem publicar em loja |
| **D-02** Fila com identificador único | Enviar depois, sem digitar de novo e sem duplicar |
| **D-03** Um servidor e um PostgreSQL | Manter poucas peças para publicar e cuidar |
| **D-04** Estoque por lote | Ligar peso e validade, e indicar o que sai primeiro |
| **D-05** Retirada com internet | Bloquear cadastro vencido e dia errado com o dado atual |
| **D-06** Aviso calculado na tela | Avisar com dois dias, sem tarefa agendada |
| **D-07** Login próprio | Mostrar quem registrou e bloquear uma conta na hora |
| **D-08** PDF na hora | Entregar o relatório de um doador, sem dado de outro |
| **D-09** Hospedagem gerenciada | Ter HTTPS e backup sem administrar servidor |

A regra **C-01** é respeitada: o PostgreSQL é o único banco do sistema. O celular usa o armazenamento do próprio navegador (IndexedDB) só como fila de envio e cópia das listas.

## Chokepoints

- **Fila no celular:** até o envio, o registro existe só naquele aparelho. O app mostra em destaque o que falta enviar.
- **Servidor:** parado, não há retirada nem divisão. Os registros do galpão continuam no celular.
- **PostgreSQL:** guarda todos os dados enviados. Além do backup da plataforma, que cobre 3 dias, há uma cópia semanal fora dela e um teste de restauração.

## Suposições que mudam o desenho

- **Pesagem por parceiro (PA-07).** Sem ela, não há como somar os quilos de cada doador para o relatório.
- **Estoque por lote (PA-14).** Quem separa informa os quilos de cada validade.
- **Retirada com sinal (PA-08 e PA-19).** Se precisar funcionar sem internet, o bloqueio por cadastro vencido usaria dados que podem estar velhos.
- **Aviso na tela (PA-06).** Notificação ou e-mail pedem uma tarefa diária, e WhatsApp pede também um serviço de fora.
- **Orçamento.** Ninguém disse um valor. A conta usa cerca de US$ 13 por mês, mais o disco.

As demais suposições estão no `motivo` de cada decisão.

## O que ficou de fora

- Portal de doadores, rota da Kombi, escala de voluntários e doação em dinheiro, descartados ou adiados na reunião.
- Consulta do estoque pelas entidades, em aberto (PA-03).
- Validade estimada para hortifruti, em aberto (PA-01). Por enquanto, o lote fica "sem data", sem aviso, em uma lista própria.

## Fontes principais

- Uso sem internet: [Using IndexedDB, MDN](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB), [regra dos 7 dias, WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) e [Background Sync, Can I use](https://caniuse.com/background-sync)
- Envio sem repetição: [INSERT, PostgreSQL](https://www.postgresql.org/docs/current/sql-insert.html) e [Idempotent requests, Stripe](https://docs.stripe.com/api/idempotent_requests)
- Estrutura e estoque: [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [Account](https://martinfowler.com/eaaDev/Account.html) e [Explicit Locking, PostgreSQL](https://www.postgresql.org/docs/current/explicit-locking.html)
- Datas e regras no banco: [Date/Time Functions](https://www.postgresql.org/docs/current/functions-datetime.html) e [Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- Login: [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) e [Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), OWASP
- PDF: [PDFKit](https://pdfkit.org/docs/getting_started.html)
- Hospedagem: [preços](https://render.com/pricing), [backups](https://render.com/docs/postgresql-backups) e [regiões](https://render.com/docs/regions) da Render; [Managed Postgres, Fly.io](https://docs.fly.io/mpg)
