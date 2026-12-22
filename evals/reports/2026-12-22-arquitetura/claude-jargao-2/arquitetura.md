# Arquitetura

## Visão geral

O sistema é uma aplicação com dois processos e um banco. A **aplicação web** atende o fiscal e o almoxarifado. O **processo de segundo plano** consulta a SEFAZ, envia manifestações, valida as notas e fala com o ERP. O **PostgreSQL** guarda tudo o que o sistema precisa lembrar, inclusive a fila de tarefas. Os XMLs ficam no storage do ERP.

O volume é de cerca de 1.800 notas por mês. Nenhum requisito pede mais peças do que essas.

## Como uma nota atravessa o sistema

1. O processo de segundo plano consulta a SEFAZ para um CNPJ, a partir do último NSU guardado. Ele pede lotes até não haver documento novo e marca a próxima consulta para uma hora depois.
2. O lote e o novo NSU são gravados juntos no banco. Se algo falhar depois disso, nada precisa ser pedido de novo à SEFAZ.
3. O resumo de uma nota gera a tarefa de ciência da operação, que é enviada sem ação de ninguém.
4. Com a ciência registrada, a SEFAZ libera o XML completo. Ele chega numa consulta seguinte, com outro NSU, e vai para o storage do ERP.
5. O sistema compara o NCM de cada item com o cadastro do ERP e busca o CFOP de entrada na tabela de-para. NCM diferente ou CFOP ausente mandam a nota para a fila do fiscal.
6. O almoxarifado registra a entrada física. Só então a confirmação da operação entra na fila de envio.
7. O fiscal lança a nota sem pendência. O sistema confere o NCM de novo e envia o lançamento ao ERP.

Outros caminhos:

- **CT-e:** vem de outro serviço da SEFAZ, com NSU próprio. O vínculo com as NF-es usa as chaves que estão dentro dele. Se a NF-e ainda não chegou, a chave fica guardada, e o vínculo é feito quando ela chegar.
- **Cancelamento:** chega pela mesma consulta. O fiscal recebe um aviso na tela, e nada é estornado.
- **Mais de 30 dias com ciência e sem confirmação:** uma verificação diária cria o alerta na tela.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01: uma aplicação, dois processos | As consultas rodam sem depender das telas. |
| D-02: conversa direta com a SEFAZ | O sistema controla o NSU e o certificado, sem mensalidade. |
| D-03: agenda e NSU no PostgreSQL | Cumpre a espera de uma hora e retoma após uma queda. |
| D-04: fila no PostgreSQL | Uma SEFAZ fora do ar não perde manifestação. |
| D-05: XML no storage do ERP | Atende a guarda e não perde lote se o storage cair. |
| D-06: adaptador do ERP | Concentra num módulo o que depende do ERP. |
| D-07: um servidor Linux na rede do ERP | Alcança o storage e a API, e protege o certificado. |
| D-08: contas próprias, dois papéis | Separa o que cada setor pode fazer. |

**Hora cheia ou uma hora de espera.** O RF-04 pede uma consulta por hora, e a RN-01 proíbe consultar antes de uma hora. A D-03 dá prioridade à RN-01, porque a SEFAZ bloqueia o CNPJ por uma hora quando a regra é quebrada. O horário atrasa alguns segundos por rodada e, de tempos em tempos, uma hora do relógio pode ficar sem consulta.

**Prazos da SEFAZ.** A ciência vale até 10 dias depois da autorização da nota, e a confirmação, até 90. Pelo Ajuste SINIEF 14/26, o silêncio equivale à confirmação. Por isso o alerta de 30 dias também protege contra confirmar sem querer uma nota que o material não acompanhou.

## Chokepoints

- **PostgreSQL:** se parar, o sistema para. Pede backup diário fora do servidor, com restauração testada.
- **Processo de segundo plano:** o risco é parar sem ninguém notar. A SEFAZ mantém os documentos por cerca de 90 dias. A tela mostra a última consulta de cada CNPJ e avisa sobre atraso, falha ou certificado perto de vencer.
- **SEFAZ NF-e:** é a única fonte das notas. Se outro sistema consultar os mesmos CNPJs, os dois podem ser bloqueados.

## O que ficou de fora

- Emissão de nota de saída e SPED (RN-07).
- Estorno automático (RN-06).
- Envio de e-mail: os avisos aparecem na tela até a PA-05 ser respondida.
- Rateio de frete, tolerância de valor e crédito do Simples Nacional (PA-01, PA-02 e PA-03).

## Suposições que podem mudar o desenho

- O ERP tem API para ler produtos e lançar notas. Sem ela, o adaptador troca arquivos.
- O almoxarifado registra a entrada física neste sistema. Se ela já é feita no ERP, o adaptador passa a lê-la de lá.
- O fiscal aciona o lançamento (PA-09), e a confirmação sai sozinha depois da entrada física (PA-04).
- Há um servidor Linux disponível, e a equipe pode manter Java.

## Fontes

As notas técnicas 2014.002 e 2020.001 foram lidas em cópias de terceiros, porque o portal da NF-e não abriu durante a pesquisa. Convém conferir os originais antes de codificar.

- SEFAZ: [NT 2014.002 v1.40](https://www.reformatributaria.com/wp-content/uploads/2026/07/NT2014.002_v1.40-WsNFeDistribuicaoDFe-CNPJ-alfa.pdf), [NT 2015.002 v1.05](https://www.cte.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=LLSQYxGtwv0=), [NT 2020.001 v1.50](https://inventti.com.br/wp-content/uploads/2024/03/NT_2020.001-v1.50.pdf), [Ajuste SINIEF 14/26](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2026/ajuste-sinief-14-26)
- Integração: [Java_NFe](https://github.com/Samuel-Oliveira/Java_NFe), [Java_CTe](https://github.com/Samuel-Oliveira/Java_CTe), [preços da Focus NFe](https://focusnfe.com.br/precos/), [Anti-Corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer)
- Fila e agenda: [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [Google SRE sobre cron](https://sre.google/sre-book/distributed-periodic-scheduling/)
- Guarda do XML: [BinaryFilesInDB](https://wiki.postgresql.org/wiki/BinaryFilesInDB), [Ajuste SINIEF 07/05](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ007_05), [CTN](https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm)
- Estrutura e acesso: [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html), [systemd Credentials](https://systemd.io/CREDENTIALS/), [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [ITI](https://www.gov.br/iti/pt-br/assuntos/comite-gestor/perguntas-frequentes-cg-icp-brasil)

As demais fontes estão em cada decisão de `decisoes.yaml`.
