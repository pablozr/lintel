# Arquitetura da entrada de notas

## Visão geral

O sistema é uma aplicação com três processos, um banco PostgreSQL e uma fila RabbitMQ, num servidor só (D-06):

- A **aplicação web** atende o fiscal.
- O **publicador** procura no banco o que chegou à hora de executar e põe na fila.
- O **worker**, um processo que trabalha sem tela, recebe as tarefas da fila e conversa com a SEFAZ, o ERP e o storage do ERP.

Todo trabalho em segundo plano passa pela fila (D-03). Cada tarefa é gravada antes no PostgreSQL e só é encerrada lá quando termina. Assim, uma mensagem perdida é reenviada, e uma repetida é ignorada.

A fila do fiscal é outra coisa: é uma lista de notas na tela, guardada no PostgreSQL.

## Como uma nota atravessa o sistema

1. **Busca.** A cada hora, para cada CNPJ, o publicador põe uma rodada na fila. O worker confere no banco se a hora já passou e consulta a distribuição de NF-e e a de CT-e a partir do último NSU guardado (D-01, D-02).
2. **Resumo.** Chega o resumo da nota. O worker grava a nota e cria a tarefa de ciência, que passa pela fila e segue para a SEFAZ (D-03).
3. **XML completo.** A SEFAZ o libera com um NSU novo, e ele chega numa rodada seguinte. O worker guarda o arquivo no storage do ERP e, só depois, avança o NSU (D-04).
4. **Validação.** O worker compara o NCM com o cadastro do ERP e busca o CFOP de entrada na tabela de-para. Se o NCM diverge ou o CFOP não está na tabela, a nota vai para a fila do fiscal.
5. **Lançamento.** O fiscal manda lançar, e o adaptador envia a nota ao ERP (D-05). Nota com NCM divergente fica bloqueada.
6. **Entrada física.** O almoxarifado dá entrada no ERP. O worker lê esse registro e envia a confirmação da operação.

**Outros caminhos:**

- **CT-e:** o sistema guarda todas as chaves de NF-e que vêm nele. Se a NF-e ainda não chegou, o vínculo se completa quando ela chegar.
- **Cancelamento:** se a nota já foi lançada, o fiscal recebe um aviso. O lançamento no ERP não muda.
- **Nota parada:** uma verificação diária cria o alerta quando a ciência passa de 30 dias sem confirmação.
- **Desconhecimento e operação não realizada:** só saem pelo clique de um usuário do fiscal (D-07).

## O que cada decisão resolve

| Decisão | Resolve |
|---|---|
| D-01 | Receber a nota sem depender do e-mail do fornecedor nem de um intermediário pago. |
| D-02 | Respeitar a espera de uma hora, mesmo se o worker reiniciar ou a fila repetir uma mensagem. |
| D-03 | Não perder uma manifestação quando a SEFAZ está fora, e poder ligar mais workers depois. |
| D-04 | Guardar o XML onde foi pedido, sem marcar como recebido o que não foi gravado. |
| D-05 | Construir o sistema sem depender dos detalhes do ERP, ainda desconhecidos. |
| D-06 | Manter tudo num código e num servidor. |
| D-07 | Saber quem do fiscal tomou cada decisão. |
| D-08 | Enviar eventos sem ação humana, com o certificado protegido. |

## Prazos da SEFAZ que afetam o projeto

- **Manifestação conclusiva em 90 dias.** As fontes consultadas dizem que o prazo caiu de 180 para 90 dias da autorização da nota, desde 01/06/2026. Passado o prazo sem manifestação, a nota conta como confirmada. O alerta de 30 dias ainda deixa tempo para agir, mas a fila do fiscal deve mostrar quantos dias faltam.
- **Ciência em 10 dias** da autorização. Uma parada longa do worker pode perder esse prazo.
- **Até três meses de documentos.** Um CNPJ novo na distribuição, ou parado há mais de 60 dias, não recebe as NF-es antigas. Convém ativar os dois CNPJs em produção cedo.
- **Um consumidor por vez.** Outro programa que consulte o mesmo CNPJ fora da mesma sequência de NSU pode causar a rejeição 656.

## Chokepoints

- **PostgreSQL:** se parar, tudo para. Backup diário fora do servidor, com restauração testada.
- **Publicador e RabbitMQ:** se um deles parar, nada roda em segundo plano, mas as tarefas continuam no PostgreSQL. Reinício automático e alerta de disco e de mensagens acumuladas.
- **Worker:** se parar, as notas deixam de chegar em silêncio. A tela avisa quando um CNPJ passa de duas horas sem rodada concluída e quando o certificado está para vencer.
- **Storage do ERP:** se ficar fora, a captura espera por ele. O backup dele precisa ser confirmado com quem cuida do ERP.

## O que ficou de fora

- Emissão de nota de saída e SPED (RN-07).
- Rateio de frete, tolerância de valor contra o pedido de compra e crédito do Simples Nacional: dependem de PA-01, PA-02 e PA-03.
- Envio de e-mail: alertas e avisos aparecem na tela até a PA-05 ser respondida.
- Exclusão de XML: nada é apagado. A contagem dos cinco anos segue em aberto (PA-10), e pelo CTN ela pode passar de cinco anos da emissão.
- Linguagem de programação: nenhum requisito a define. As bibliotecas abertas consultadas para a SEFAZ são em PHP.

## Fontes

- **SEFAZ:** [sped-nfe, DistDFe](https://raw.githubusercontent.com/nfephp-org/sped-nfe/master/docs/metodos/DistDFe.md), [sped-nfe, Manifesta](https://raw.githubusercontent.com/nfephp-org/sped-nfe/master/docs/metodos/Manifesta.md), [sped-cte, Tools.php](https://raw.githubusercontent.com/nfephp-org/sped-cte/master/src/Tools.php), [Senior, NT 2014.002](https://documentacao.senior.com.br/exigenciaslegais/noticias/federal/2022/2022-03-10-nt-2014-002-atualizacao-das-regras-de-uso-indevido-do-web-service-nfedistribuicaodfe), [Senior, NT 2020.001 v1.60](https://documentacao.senior.com.br/exigenciaslegais/noticias/federal/2026/2026-04-27-nf-e-nota-tecnica-no-2020-001-v-1-60-evento-de-manifestacao-do-destinatario), [Inventti, Ajuste SINIEF 14/2026](https://inventti.com.br/nf-e-manifestacao-do-destinatario-passa-para-90-dias-com-o-ajuste-sinief-no-14-2026/), [NFE.io, periodicidade](https://nfe.io/docs/distribuicao-processamento-e-periodicidade/), [Focus NFe, NT 2014.002](https://focusnfe.com.br/notas-tecnicas/nfe/2014-002/), [Focus NFe, Preços](https://focusnfe.com.br/precos/)
- **Fila e agenda:** [RabbitMQ, Confirms](https://www.rabbitmq.com/docs/confirms), [RabbitMQ, Queues](https://www.rabbitmq.com/docs/queues), [RabbitMQ, Quorum Queues](https://www.rabbitmq.com/docs/quorum-queues), [RabbitMQ, Production Checklist](https://www.rabbitmq.com/docs/production-checklist), [Amazon SQS](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues-at-least-once-delivery.html), [PostgreSQL, SELECT](https://www.postgresql.org/docs/current/sql-select.html), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [Prequel](https://www.prequel.co/blog/sql-maxis-why-we-ditched-rabbitmq-and-replaced-it-with-a-postgres-queue), [pg_cron](https://github.com/citusdata/pg_cron), [APScheduler, FAQ](https://apscheduler.readthedocs.io/en/3.x/faq.html)
- **Guarda do XML:** [PostgreSQL Wiki](https://wiki.postgresql.org/wiki/BinaryFilesInDB), [GitLab, Integrity check](https://docs.gitlab.com/administration/raketasks/check/), [CTN](https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm)
- **Estrutura e ERP:** [Anti-Corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer), [IntegrationDatabase](https://martinfowler.com/bliki/IntegrationDatabase.html), [File Transfer](https://www.enterpriseintegrationpatterns.com/patterns/messaging/FileTransferIntegration.html), [Web-Queue-Worker](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/web-queue-worker), [MicroservicePremium](https://martinfowler.com/bliki/MicroservicePremium.html)
- **Login e certificado:** [OWASP, senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP, autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [OWASP, segredos](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html), [ITI](https://www.gov.br/iti/pt-br/acesso-a-informacao/perguntas-frequentes/certificacao-digital), [Keycloak](https://www.keycloak.org/high-availability/single-cluster/concepts-memory-and-cpu-sizing)
