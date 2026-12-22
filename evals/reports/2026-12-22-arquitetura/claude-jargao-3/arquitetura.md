# Arquitetura: entrada de notas de fornecedor

## Visão geral

O sistema é uma aplicação só, com um banco PostgreSQL. Ela tem duas partes: as telas, usadas pelo fiscal e pelo almoxarifado, e as rotinas de fundo, que falam com a SEFAZ, o ERP e o storage (D-01). Tudo roda em um servidor na mesma rede do ERP (D-07).

O volume informado é de cerca de 1.800 notas por mês. Ele não pede mais peças do que isso.

## Como uma nota atravessa o sistema

1. **Consulta.** De hora em hora, a rotina consulta cada CNPJ a partir do último NSU. Os documentos e o NSU novo são gravados juntos no banco (D-03).
2. **Ciência.** Se chegou só o resumo, a rotina põe a ciência na fila e a envia à SEFAZ (D-04).
3. **XML completo.** Depois da ciência, a SEFAZ entrega o XML com um NSU novo, em uma consulta seguinte. A rotina o copia para o storage do ERP e confere a cópia (D-05).
4. **Validação.** O sistema compara o NCM com o cadastro do ERP (D-06) e busca o CFOP de entrada na tabela de-para. Se o NCM diverge ou o CFOP não está na tabela, a nota vai para a fila do fiscal.
5. **Lançamento.** A nota sem divergência de NCM pode ser enviada ao ERP. A divergência bloqueia o envio.
6. **Entrada física.** O almoxarifado registra a chegada do material, e a confirmação da operação entra na fila de envios.

Outros caminhos:

- **CT-e:** vem por outro serviço da SEFAZ, com NSU próprio. As chaves dentro dele criam os vínculos com as NF-es. Se a NF-e ainda não chegou, a chave fica guardada e o vínculo se completa depois.
- **Desconhecimento e operação não realizada:** só saem com um usuário do fiscal identificado (D-04, D-08).
- **Cancelamento:** vem pela distribuição. Se a nota já foi lançada, o fiscal recebe um aviso e nada é estornado.
- **Prazo:** todo dia, uma rotina cria um alerta para cada nota com ciência há mais de 30 dias e sem confirmação.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01: uma aplicação | Uma instalação para cuidar, em vez de várias. |
| D-02: SEFAZ direta | Certificado e XML não passam por terceiros. |
| D-03: agenda no banco | Respeita a espera de uma hora e não perde o NSU em um reinício. |
| D-04: fila de envios | A manifestação não se perde se a SEFAZ estiver fora do ar. |
| D-05: XML no storage | Cumpre a guarda no ERP sem travar a consulta. |
| D-06: adaptador do ERP | Isola a parte que ainda não conhecemos. |
| D-07: servidor na rede do ERP | Evita depender de uma VPN para cada consulta ao ERP. |
| D-08: contas e papéis | Prova quem manifestou e quem deu entrada. |

A regra C-01 é cumprida: o PostgreSQL é o único banco, e a agenda e as filas são tabelas dele.

## Regras da SEFAZ que moldam o desenho

- Após uma resposta sem documento novo, a espera é de uma hora. Consultar antes ou fora da sequência bloqueia o CNPJ por uma hora.
- Todos os sistemas que consultam o mesmo CNPJ precisam seguir a mesma sequência. Se o ERP ou o contador já consulta, os dois se atrapalham.
- Na NF-e, a SEFAZ só passa a numerar documentos para o CNPJ depois da primeira consulta. Se o CNPJ nunca usou o serviço, as notas anteriores não vêm por NSU. Após 60 dias sem uso, a numeração para.
- Os documentos ficam disponíveis por 90 dias na NF-e e até três meses no CT-e.
- A ciência tem prazo de 10 dias. A manifestação final tem 90 dias desde junho de 2026, segundo a Senior e o Contábeis. O alerta de 30 dias deixa folga.

## Chokepoints

- **PostgreSQL:** guarda NSU, agenda e filas. Pede backup diário testado e cópia fora do servidor.
- **Rotinas de fundo:** são o único caminho até a SEFAZ. Se um CNPJ passar duas horas sem consulta, a tela avisa. Essas duas horas são sugestão nossa.
- **Storage do ERP:** é a guarda definitiva dos XMLs. Precisa de pasta sem limpeza automática e de backup.

## O que ficou de fora

- Emissão de nota de saída e SPED (RN-07).
- Rateio de frete, tolerância de valor e Simples Nacional, que dependem de PA-01, PA-02 e PA-03.
- E-mail de alerta. Os avisos aparecem na tela até a PA-05 ser respondida.
- Exclusão de XML antigo. O sistema não apaga nada até a PA-10 ser respondida.
- Segundo servidor de reserva. Nenhum requisito pede disponibilidade mínima.

## Suposições a confirmar

- O ERP e o storage ficam na rede da empresa.
- O almoxarifado registra a entrada física neste sistema. Se for no ERP, o adaptador passa a ler esse registro.
- O fiscal pede o lançamento na tela, e o sistema o envia ao ERP.
- Produto da nota e produto do cadastro têm alguma ligação (PA-07). Sem ela, a comparação de NCM não funciona.

## Cuidados com as fontes

- O Portal da NF-e não abriu na pesquisa. A NT 2014.002 foi lida em cópia de terceiro, e a do CT-e na versão de 2016. Confira as versões atuais antes de implementar.
- O ITI admite o uso do certificado A1 até março de 2029. A troca do tipo de certificado deve ficar isolada no código.

## Fontes

**SEFAZ:** [NT 2014.002 v1.40](https://www.reformatributaria.com/wp-content/uploads/2026/07/NT2014.002_v1.40-WsNFeDistribuicaoDFe-CNPJ-alfa.pdf) · [NT 2015/002 do CT-e](https://www.cte.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=5c1PwLTdrCA%3D) · [Senior: NT 2020.001 v1.60](https://documentacao.senior.com.br/exigenciaslegais/noticias/federal/2026/2026-04-27-nf-e-nota-tecnica-no-2020-001-v-1-60-evento-de-manifestacao-do-destinatario) · [Contábeis: novo prazo da manifestação](https://www.contabeis.com.br/noticias/77258/novo-prazo-para-manifestacao-do-destinatario-na-nfe-ja-esta-valendo/)

**Bibliotecas e APIs:** [Zeus DFe.NET](https://github.com/ZeusAutomacao/DFe.NET) · [sped-nfe](https://packagist.org/packages/nfephp-org/sped-nfe) · [sped-cte](https://packagist.org/packages/nfephp-org/sped-cte) · [Java_NFe](https://github.com/Samuel-Oliveira/Java_NFe) · [Focus NFe](https://focusnfe.com.br/precos/) · [NFE.io](https://nfe.io/docs/distribuicao-processamento-e-periodicidade/)

**Aplicação, agenda e fila:** [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html) · [Microsserviços, Microsoft](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices) · [PostgreSQL: SELECT](https://www.postgresql.org/docs/current/sql-select.html) · [PostgreSQL: Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html) · [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) · [Prequel](https://www.prequel.co/blog/sql-maxis-why-we-ditched-rabbitmq-and-replaced-it-with-a-postgres-queue) · [RabbitMQ](https://www.rabbitmq.com/docs/reliability) · [pg_cron](https://github.com/citusdata/pg_cron) · [cron(8)](https://man7.org/linux/man-pages/man8/cron.8.html)

**XML e ERP:** [BinaryFilesInDB](https://wiki.postgresql.org/wiki/BinaryFilesInDB) · [Neon](https://neon.com/faqs/keep-postgres-metadata-in-sync-with-bucket) · [Ajuste SINIEF 07/05](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ007_05) · [CTN](https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm) · [Anti-Corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer) · [Shared Database](https://www.enterpriseintegrationpatterns.com/patterns/messaging/SharedDataBaseIntegration.html) · [File Transfer](https://www.enterpriseintegrationpatterns.com/patterns/messaging/FileTransferIntegration.html)

**Hospedagem e acesso:** [AWS REL02-BP02](https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_network_topology_ha_conn_private_networks.html) · [OWASP: chaves](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html) · [OWASP: autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) · [OWASP: autorização](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) · [OpenID Connect](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc) · [ITI: certificado A1](https://www.gov.br/iti/pt-br/assuntos/comite-gestor/perguntas-frequentes-cg-icp-brasil)
