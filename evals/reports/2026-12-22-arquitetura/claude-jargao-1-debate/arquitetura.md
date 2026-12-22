# Arquitetura: entrada de notas de fornecedor

## Visão geral

Um único sistema, com dois processos e um PostgreSQL, numa máquina virtual. A **aplicação web** atende o fiscal e o almoxarifado. O **processo de segundo plano** fala com a SEFAZ, com o ERP e com o storage. Todo trabalho de segundo plano passa por uma **fila**, que é uma tabela do próprio PostgreSQL (D-02). Quem precisa de algo grava uma tarefa, e o processo de segundo plano executa. Se falhar, a tarefa volta à fila com espera.

O volume citado na reunião é de cerca de 1.800 notas por mês. Nada nos requisitos pede mais peças que essas.

## Como uma nota atravessa o sistema

1. **Consulta.** O processo de segundo plano consulta a SEFAZ para cada CNPJ, em dois serviços: NF-e e CT-e. Cada par tem o seu NSU. Ele busca os lotes seguintes até acabar e enfileira a próxima consulta para 60 minutos depois. Só pode haver uma consulta na fila por CNPJ e serviço.
2. **Gravação.** Lote e NSU entram no banco na mesma transação. Uma tarefa copia o XML para o storage do ERP.
3. **Ciência.** O resumo de uma nota gera a tarefa de ciência. O XML completo chega numa consulta seguinte.
4. **Conferência.** Com o XML completo, o sistema compara o NCM com o cadastro do ERP e procura o CFOP na tabela de-para. Se algo não bate, a nota vai para a fila do fiscal, sem CFOP preenchido por palpite.
5. **Entrada física.** O almoxarifado registra a chegada. Na mesma transação nasce a tarefa de confirmação da operação. Sem esse registro, a confirmação é recusada.
6. **Lançamento.** O fiscal manda lançar. O sistema confere o NCM de novo e envia a nota à API do ERP.

**CT-e:** ao chegar, é ligado às NF-es pelas chaves que traz. Se a nota ainda não chegou, a chave fica guardada e a ligação é feita depois.

**Cancelamento:** gera um aviso ao fiscal que identifica a nota. Nada é estornado.

**Prazo:** uma verificação diária, também tarefa da fila, cria um aviso para nota com ciência há mais de 30 dias e sem confirmação.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01: um sistema, dois processos | A tela não espera a SEFAZ, e a consulta não depende da tela. |
| D-02: segundo plano por uma fila no PostgreSQL | Toda tarefa tem o mesmo controle de falha, e o intervalo de uma hora vale mesmo após reinício. |
| D-03: direto com a SEFAZ, em Java | O sistema controla o NSU e a frequência, que causam a rejeição 656. |
| D-04: lote no banco, XML no storage | Uma queda do storage não perde documento nem obriga a repetir consulta. |
| D-05: API do ERP em módulo próprio | O ERP aplica as regras dele, e nota divergente não é lançada. |
| D-06: máquina virtual com Compose | Um servidor para cuidar, com backup fora dele. |
| D-07: login próprio com dois papéis | Toda manifestação manual tem uma pessoa do fiscal identificada. |

## Pontos de atenção (chokepoints)

- **PostgreSQL:** guarda também a fila; se parar, tudo para. Backup diário fora da máquina, com restauração testada.
- **Processo de segundo plano:** se parar em silêncio, as notas deixam de chegar. A tela avisa quando um CNPJ passa de duas horas sem consulta.
- **SEFAZ:** bloqueia o CNPJ por uma hora quando há consumo indevido. Nenhum outro programa deve consultar os mesmos CNPJs por NSU.

## Duas regras oficiais que mudam a conversa

- **Prazo para confirmar ou desconhecer: 90 dias desde a autorização da nota.** Passado o prazo sem manifestação, a operação é considerada ocorrida, com efeito de confirmação ([Ajuste SINIEF 14/26](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2026/ajuste-sinief-14-26)). Uma nota esquecida na fila acaba valendo como confirmada. O alerta de 30 dias ajuda, mas ele cobre só um momento.
- **Guarda do XML.** O [Ajuste SINIEF 2/25](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2025/ajuste-sinief-2-25) fixa 132 meses, em acordo entre os fiscos. O texto não diz que obriga a empresa. O requisito continua em cinco anos, e o sistema não apaga XML em nenhum prazo. O contador deve dizer qual vale.

O prazo da ciência seria de 10 dias desde a autorização, segundo a [Senior](https://documentacao.senior.com.br/exigenciaslegais/noticias/federal/2026/2026-04-27-nf-e-nota-tecnica-no-2020-001-v-1-60-evento-de-manifestacao-do-destinatario). Não achamos esse número no texto oficial que lemos.

## O que ficou de fora

- Emissão de nota de saída e SPED (RN-07).
- Rateio de frete, tolerância de valor e Simples Nacional: aguardam resposta (PA-01, PA-02 e PA-03).
- Aviso por e-mail: os avisos ficam na tela até a PA-05 ser respondida.

## Limites desta pesquisa

As regras da distribuição vêm de resumos da Focus NFe e da TecnoSpeed, porque não conseguimos ler o texto das notas técnicas da SEFAZ. Antes de construir, confira nelas a espera de uma hora no CT-e e o formato em que o cancelamento chega. Teste em homologação os quatro eventos de manifestação pela biblioteca.

## Fontes

- SEFAZ: [NT 2014.002, por TecnoSpeed](https://blog.tecnospeed.com.br/?p=15660), [NT 2014.002, por Focus NFe](https://focusnfe.com.br/notas-tecnicas/nfe/2014-002/), [NT 2015.002 do CT-e, por TecnoSpeed](https://blog.tecnospeed.com.br/ct-e-nota-tecnica-2015-002-web-service-de-distribuicao-de-df-e-de-interesse-dos-atores-do-ct-e-o-ctedistribuicaodfe/)
- Integração: [wmixvideo/nfe](https://github.com/wmixvideo/nfe), [DFe.NET](https://github.com/ZeusAutomacao/DFe.NET), [preços da Focus NFe](https://focusnfe.com.br/precos/), [Anti-corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer), [Shared Database](https://www.enterpriseintegrationpatterns.com/patterns/messaging/SharedDataBaseIntegration.html)
- Banco e fila: [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [índices parciais](https://www.postgresql.org/docs/current/indexes-partial.html), [db-scheduler](https://github.com/kagkarlsson/db-scheduler), [RabbitMQ: quorum queues](https://www.rabbitmq.com/docs/quorum-queues), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [Postgres queues](https://brandur.org/postgres-queues), [arquivos no banco](https://wiki.postgresql.org/wiki/BinaryFilesInDB), [pg_dump](https://www.postgresql.org/docs/current/backup-dump.html)
- Estrutura e hospedagem: [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html), [Compose em produção](https://docs.docker.com/compose/how-tos/production/), [secrets no Compose](https://docs.docker.com/compose/how-tos/use-secrets/), [Kubernetes em produção](https://kubernetes.io/docs/setup/production-environment/)
- Login: [senhas, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [autenticação, OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OpenID Connect, Microsoft](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc)
