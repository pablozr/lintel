# Arquitetura da entrada de notas

## Visão geral

O sistema é um programa em Python com um banco PostgreSQL. Ele tem dois módulos: as telas do fiscal e as rotinas automáticas. As rotinas buscam documentos na SEFAZ de hora em hora. O ERP continua dono do cadastro de produtos, da entrada física, dos lançamentos e do storage de XML.

São cerca de 1.800 notas por mês e dois CNPJs. Nenhum requisito pede mais peças do que isso (D-01).

## Como uma nota atravessa o sistema

1. **Consulta.** A cada hora, a rotina consulta NF-e e CT-e de um CNPJ, a partir do último NSU guardado. Se há mais documentos, pede o lote seguinte na mesma rodada. Documentos e NSU são gravados juntos.
2. **Ciência.** O resumo da nota gera uma tarefa de ciência, e a rotina a envia à SEFAZ.
3. **XML completo.** A SEFAZ libera o XML em um NSU novo, que chega em uma rodada seguinte. O XML é copiado para o storage do ERP.
4. **Conferência.** O sistema compara o NCM com o cadastro e busca o CFOP de entrada na tabela de-para. NCM diferente ou CFOP ausente põe a nota na fila do fiscal e bloqueia o lançamento.
5. **Lançamento.** O fiscal lança pela tela a nota sem pendência, e o sistema chama a API do ERP.
6. **Confirmação.** Quando a entrada física aparece no ERP, o sistema envia a confirmação da operação. Ela pode vir antes ou depois do lançamento, conforme a resposta da PA-09.

O CT-e segue os passos 1 e 3 e é ligado às NF-es pelas chaves que traz. Se a NF-e ainda não chegou, a chave fica guardada e o vínculo aparece quando ela chegar. Um CT-e pode vir sem nenhuma chave de NF-e; nesse caso, ele aparece sem vínculo.

O cancelamento também chega pela consulta. Se a nota já foi lançada, o fiscal recebe um aviso e nada é estornado.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01 | Mantém uma só instalação para cuidar. |
| D-02 | Evita a rejeição 656: espera uma hora após a última resposta e guarda o NSU por CNPJ e por serviço. |
| D-03 | Não perde manifestação quando a SEFAZ cai, e só confirma com entrada física. |
| D-04 | Cumpre a guarda no storage do ERP sem perder XML quando ele está fora do ar. |
| D-05 | Lê e lança no ERP pela API, com o bloqueio de NCM antes do lançamento. |
| D-06 | Fala direto com a SEFAZ, com a nfelib e o certificado A1. |
| D-07 | Reúne fila, alerta de 30 dias e aviso de cancelamento em uma tela. |
| D-08 | Garante que só o fiscal manifeste desconhecimento, com registro de quem fez. |

A decisão mais discutível é a D-06. O acesso direto evita mensalidade e terceiros, mas a transmissão da nfelib está em beta. Por isso, a primeira entrega deve provar em homologação a consulta de NF-e, a de CT-e e a manifestação. Se falhar, a API paga é a saída, e o módulo próprio limita a troca a um ponto do código.

## Prazos da lei que afetam o desenho

- **Ciência:** até 10 dias da autorização da nota.
- **Confirmação, desconhecimento e operação não realizada:** até 90 dias da autorização. Eram 180 até maio de 2026. Há prazos próprios para certas operações, no Anexo II do Ajuste SINIEF 7/05, que não foi lido.
- **Sem resposta em 90 dias:** a operação é considerada confirmada. O alerta de 30 dias deixa tempo para agir antes disso.

## Chokepoints

- **Rotinas automáticas:** são o único executor. Se pararem, nenhuma nota entra. Um vigia externo avisa quando uma rodada atrasa.
- **PostgreSQL:** guarda o NSU e as tarefas. Precisa de backup contínuo com restauração testada.
- **Storage do ERP:** tem a única cópia do XML depois da cópia. É preciso confirmar o backup e restringir a exclusão.

## O que ficou de fora

- Emissão de nota de saída e SPED (RN-07).
- Rateio de frete, tolerância de valor com o pedido e Simples Nacional. Dependem das perguntas PA-01, PA-02 e PA-03.
- E-mail de aviso, até a resposta da PA-05.
- Notas anteriores à primeira consulta: a SEFAZ não gera NSU retroativo no primeiro acesso.
- Descarte de XML com mais de cinco anos.

## Fontes

**SEFAZ e legislação**

- [NT 2014.002 v1.40, distribuição de NF-e](https://www.reformatributaria.com/wp-content/uploads/2026/07/NT2014.002_v1.40-WsNFeDistribuicaoDFe-CNPJ-alfa.pdf). É uma cópia em site de terceiro; o portal nacional não abriu na pesquisa.
- [Portal do CT-e: web services](https://www.cte.fazenda.gov.br/portal/webServices.aspx?tipoConteudo=wpdBtfbTMrw=)
- [NFE.io: processamento e periodicidade](https://nfe.io/docs/distribuicao-processamento-e-periodicidade/)
- [Ajuste SINIEF 7/05](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ007_05) e [Ajuste SINIEF 14/26](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2026/AJ014_26)
- [Código Tributário Nacional](https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm)
- [Resolução CG ICP-Brasil 211/2024, cópia não oficial](https://www.normasbrasil.com.br/norma/resolucao-211-2024_467990.html)
- [Omie: rejeição 573](https://ajuda.omie.com.br/pt-BR/articles/6612089-573-rejeicao-duplicidade-de-evento)
- [Senior: leiaute do CT-e, chaves de NF-e](https://documentacao.senior.com.br/gestaoempresarialerp/5.10.4/integracoes/ct-e/integracao-cte-leiaute.htm)

**Bibliotecas e serviços**

- [nfelib](https://github.com/akretion/nfelib) e [sped-nfe](https://github.com/nfephp-org/sped-nfe)
- [NFE.io: endpoints](https://nfe.io/docs/distribuicao-nfe-cte-endpoints-nfe/) e [Focus NFe: NF-e recebidas](https://doc.focusnfe.com.br/reference/nfe-recebidas.md)

**Técnica**

- PostgreSQL: [SELECT e SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html) e [BinaryFilesInDB](https://wiki.postgresql.org/wiki/BinaryFilesInDB)
- [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) e [RabbitMQ: Reliability Guide](https://www.rabbitmq.com/docs/reliability)
- Martin Fowler: [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html), [MicroservicePremium](https://martinfowler.com/bliki/MicroservicePremium.html) e [IntegrationDatabase](https://martinfowler.com/bliki/IntegrationDatabase.html)
- [Microsoft: Anti-Corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer) e [Recurly: webhooks](https://docs.recurly.com/recurly-subscriptions/v2.29/docs/best-practices)
- OWASP: [Key Management](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html), [Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) e [Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
