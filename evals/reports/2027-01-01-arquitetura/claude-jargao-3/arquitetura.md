# Arquitetura da entrada de notas de fornecedor

## Visão geral

O sistema é uma aplicação em um servidor ao lado do ERP, com dois processos: as **telas do fiscal** e as **rotinas em segundo plano**. Os dois usam um único PostgreSQL. Só as rotinas chamam a SEFAZ e a API do ERP. Os XMLs ficam no storage do ERP.

O volume citado na reunião é de cerca de 1.800 notas por mês, em dois CNPJs. Um servidor e um banco atendem.

## Como uma nota atravessa o sistema

1. **Consulta.** A cada hora, as rotinas abrem uma rodada por CNPJ. Elas pedem à SEFAZ o que veio depois do último NSU, primeiro de NF-e e depois de CT-e. Enquanto houver documento novo, a rodada continua.
2. **Ciência.** O resumo da nota é gravado junto com uma tarefa de ciência da operação. As rotinas enviam a ciência.
3. **XML completo.** Ele chega em uma rodada seguinte, com outro NSU. É gravado no banco e copiado para o storage do ERP.
4. **Validação.** As rotinas comparam o NCM com o cadastro do ERP e buscam o CFOP de entrada na tabela de-para. Com NCM diferente ou CFOP fora da tabela, a nota vai para a fila do fiscal.
5. **Frete.** O CT-e é ligado às notas pelas chaves que traz. Se ele chega antes da nota, o vínculo se completa depois.
6. **Lançamento.** O fiscal pede o lançamento. As rotinas conferem o NCM de novo e enviam a nota ao ERP.
7. **Entrada física e confirmação.** O almoxarifado registra a entrada no ERP. As rotinas leem esse registro e enviam a confirmação da operação. Sem entrada registrada, o sistema recusa a confirmação.
8. **Exceções.** Passados mais de 30 dias com ciência e sem confirmação, surge um alerta. Se o fornecedor cancela uma nota já lançada, o fiscal recebe um aviso e nada é estornado.

A ordem entre os passos 6 e 7 está em aberto (PA-09). O desenho funciona nas duas ordens.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| **D-01** | O sistema chama a SEFAZ diretamente, com bibliotecas abertas e o certificado da empresa. |
| **D-02** | A agenda e os NSUs ficam no banco. Reiniciar o servidor não antecipa uma consulta, o que evita a rejeição 656. |
| **D-03** | Manifestações e lançamentos passam por uma fila no banco. Se a SEFAZ ou o ERP cair, o envio sai depois. |
| **D-04** | O XML é salvo junto com o NSU e depois vai para o storage do ERP. Uma falha do storage não perde documento. |
| **D-05** | As rotinas leem entrada física e NCM pela API do ERP. |
| **D-06** | O lançamento parte do sistema novo, onde fica a trava de NCM. |
| **D-07** | Cada pessoa do fiscal tem conta própria, e as ações manuais têm autor. |
| **D-08** | Tudo roda em um servidor na rede da empresa. |

## Cuidados que a pesquisa mostrou

- **Comece a consultar cedo.** Segundo a [NT 2014.002](https://www.reformatributaria.com/wp-content/uploads/2026/07/NT2014.002_v1.40-WsNFeDistribuicaoDFe-CNPJ-alfa.pdf), o NSU de NF-e só é gerado a partir da primeira consulta do CNPJ, sem retroativo. A geração para após 60 dias sem uso. Mantenha a caixa de e-mail do fiscal durante a transição.
- **Um só sistema por CNPJ.** Se o ERP, o contador ou o sistema antigo também consultar, a SEFAZ pode devolver a [rejeição 656](https://focusnfe.com.br/blog/rejeicao-656/).
- **O prazo legal mudou.** O [Ajuste SINIEF 14/2026](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2026/AJ014_26) reduziu de 180 para 90 dias, contados da autorização da nota, o prazo de confirmação, desconhecimento e operação não realizada. Sem manifestação, a operação é tida como ocorrida. O alerta de 30 dias cabe nesse prazo, mas uma nota parada na fila pode perdê-lo. Confirme a leitura com o contador.
- **Cinco anos podem não bastar.** O prazo pode contar do [primeiro dia do ano seguinte](https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm). Por isso nenhuma rotina apaga XML (PA-10).

## Chokepoints

- **PostgreSQL:** se parar, tudo para. Precisa de backup contínuo fora do servidor e de teste de restauração.
- **Rotinas:** se pararem, as notas deixam de chegar. A tela avisa quando a última rodada atrasa e quando o certificado está perto de vencer. O certificado fica cifrado no servidor, fora do código.
- **Storage do ERP:** tem a cópia definitiva dos XMLs. Precisa de backup e não pode ter limpeza automática.

## O que ficou de fora

- Emissão de nota de saída e SPED (RN-07).
- Rateio de frete de uma nota em vários CT-es (PA-01). O vínculo é guardado, o cálculo não é feito.
- Tolerância de valor contra o pedido de compra (PA-02) e crédito do Simples Nacional (PA-03).
- Leitura automática da caixa de e-mail do fiscal.
- Servidor de filas, segundo servidor e serviços separados. Nenhum requisito pede.

## Suposições

- O ERP tem API para ler produtos e entradas físicas e para receber lançamentos.
- O ERP e o storage ficam na rede da empresa.
- A confirmação sai sozinha depois da entrada física (PA-04).
- Alguém do fiscal pede o lançamento (PA-09).
- Alertas e avisos aparecem na tela do fiscal (PA-05).
- A equipe aceita PHP, a linguagem das bibliotecas da D-01.

## Fontes

- SEFAZ: [NT 2014.002 v1.40, cópia de terceiro](https://www.reformatributaria.com/wp-content/uploads/2026/07/NT2014.002_v1.40-WsNFeDistribuicaoDFe-CNPJ-alfa.pdf), [NT 2015.002 do CT-e](https://www.cte.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=LLSQYxGtwv0=), [NT 2020.001 v1.50, com versão posterior não lida](https://inventti.com.br/wp-content/uploads/2024/03/NT_2020.001-v1.50.pdf)
- Bibliotecas e serviços: [sped-nfe](https://raw.githubusercontent.com/nfephp-org/sped-nfe/master/src/Tools.php), [sped-cte](https://raw.githubusercontent.com/nfephp-org/sped-cte/master/src/Tools.php), [preços da Focus NFe](https://focusnfe.com.br/precos/)
- Fila e agenda: [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [RabbitMQ](https://www.rabbitmq.com/docs/reliability), [systemd.timer](https://man7.org/linux/man-pages/man5/systemd.timer.5.html), [pg_cron](https://github.com/citusdata/pg_cron)
- XML: [arquivos no PostgreSQL](https://wiki.postgresql.org/wiki/BinaryFilesInDB), [Ajuste SINIEF 07/05](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ007_05)
- ERP: [Polling Consumer](https://www.enterpriseintegrationpatterns.com/patterns/messaging/PollingConsumer.html), [shared database](https://microservices.io/patterns/data/shared-database.html), [Anti-corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer), [eventos do Dynamics 365](https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/dev-itpro/business-events/home-page)
- Acesso e hospedagem: [OWASP, autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP, senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP, chaves](https://cheatsheetseries.owasp.org/cheatsheets/Key_Management_Cheat_Sheet.html), [Microsoft Entra](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc), [validade do A1](https://www.gov.br/iti/pt-br/assuntos/certificado-digital), [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html), [backup contínuo](https://www.postgresql.org/docs/current/continuous-archiving.html), [VPN Gateway](https://learn.microsoft.com/en-us/azure/vpn-gateway/vpn-gateway-about-vpngateways)
