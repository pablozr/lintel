# Arquitetura da entrada de notas

## Visão geral

O sistema é uma aplicação web e um processo de fundo, com o mesmo código e um banco PostgreSQL. Ele roda ao lado do ERP.

- O **processo de fundo** fala com a SEFAZ de hora em hora, grava o que chega e envia as manifestações.
- A **aplicação web** é onde o fiscal trata a fila, os alertas, a tabela de CFOP e as manifestações manuais.
- O **ERP** continua dono do cadastro de produtos, da entrada física e do lançamento. O storage dele guarda os XMLs.

## Como uma nota atravessa o sistema

1. Na hora marcada, o processo de fundo consulta um CNPJ a partir do último NSU. Ele busca NF-e e CT-e em lotes, até não haver mais nada.
2. Cada lote é gravado junto com o novo NSU, na mesma transação. Se algo falhar, os dois ficam como estavam.
3. Chegou o resumo de uma nota: a ciência entra na fila de manifestações e é enviada.
4. Em uma rodada seguinte, a SEFAZ entrega o XML completo. Ele é copiado para o storage do ERP e conferido pelo hash, a impressão digital do arquivo.
5. O sistema compara o NCM com o cadastro e busca o CFOP de entrada na tabela. Se o NCM diverge ou o CFOP não está na tabela, a nota vai para a fila do fiscal.
6. Antes do lançamento, a conferência roda de novo. Nota com NCM diferente não passa.
7. Quando o ERP mostra a entrada física, a confirmação da operação entra na fila e é enviada.

**CT-e.** O sistema lê as chaves de acesso de dentro do CT-e e o vincula a cada NF-e. Se a nota ainda não chegou, a chave fica guardada e o vínculo é feito quando ela chegar.

**Cancelamento.** O fiscal recebe um aviso com a nota. Lançamento, estoque e pagamento ficam como estavam.

**Prazo.** Uma vez por dia, o sistema procura notas com ciência há mais de 30 dias e sem confirmação, e cria o alerta.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01 Aplicação própria ao lado do ERP | Não depende do que o ERP permite customizar |
| D-02 Conexão direta com a SEFAZ | O certificado não sai da empresa e não há mensalidade |
| D-03 Agenda por CNPJ no banco | Evita a rejeição 656, mesmo depois de um reinício |
| D-04 Fila de manifestações | A queda da SEFAZ não perde uma ciência ou confirmação |
| D-05 XML no storage, índice no banco | Cumpre a guarda de cinco anos onde o requisito pede |
| D-06 Integração pela API do ERP | As regras do ERP continuam valendo no lançamento |
| D-07 Usuários próprios com perfil fiscal | Toda manifestação manual tem uma pessoa identificada |

## Fatos da pesquisa que pesam no projeto

- **Prazo de 90 dias.** Desde 01/06/2026, a confirmação, o desconhecimento e a operação não realizada podem ser registrados em até 90 dias da autorização da nota. Depois disso, sem nenhum registro, a operação é considerada ocorrida, [com efeito de confirmação](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ007_05). O alerta de 30 dias cabe nesse prazo. A mesma norma tem prazos menores para alguns casos (Anexo II), que não conseguimos ler por inteiro: o contador precisa dizer se algum se aplica.
- **Ciência em 10 dias.** Conta da autorização da nota, pela mesma norma.
- **Justificativa.** A operação não realizada [exige um texto](https://github.com/nfephp-org/sped-nfe/blob/master/docs/metodos/Manifesta.md). A tela precisa pedir esse campo.
- **Três meses.** A SEFAZ mantém o documento na distribuição [por até três meses](https://github.com/nfephp-org/sped-nfe/blob/master/docs/metodos/DistDFe.md). O histórico anterior não virá por esse caminho.

## Chokepoints

- **PostgreSQL:** se parar, tudo para. Backup diário com restauração testada e alerta de disco.
- **Processo de fundo:** se parar, as notas somem sem aviso. Reinício automático, aviso de CNPJ sem consulta há mais de duas horas e aviso de vencimento do certificado.
- **Storage do ERP:** guarda a única cópia definitiva do XML. Pasta sem limpeza automática, backup confirmado e conferência pelo hash.

## O que ficou de fora

- Nota de saída e SPED (RN-07).
- Rateio de frete entre vários CT-es (PA-01), tolerância de valor contra o pedido (PA-02) e crédito do Simples Nacional (PA-03). O XML guardado permite tratar os três depois.
- Envio de alertas por e-mail. Eles aparecem na tela até a PA-05 ser respondida.

## Suposições a confirmar

- O ERP tem API para ler produto e entrada física e para lançar a nota.
- O almoxarifado registra a entrada física no ERP, e ninguém lança nota de fornecedor por fora deste sistema.
- Matriz e filial têm o mesmo CNPJ base, os oito primeiros dígitos. Com isso, um certificado atende as duas na NF-e. Para o CT-e, não achamos confirmação: testar em homologação.
- O CT-e tem NSU próprio, separado do da NF-e. A fonte encontrada é indireta: testar em homologação.

## Fontes

- SEFAZ: [Ajuste SINIEF 07/05](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ007_05), [regras de uso indevido](https://documentacao.senior.com.br/exigenciaslegais/noticias/federal/2022/2022-03-10-nt-2014-002-atualizacao-das-regras-de-uso-indevido-do-web-service-nfedistribuicaodfe), [distribuição no sped-nfe](https://github.com/nfephp-org/sped-nfe/blob/master/docs/metodos/DistDFe.md), [manifestação no sped-nfe](https://github.com/nfephp-org/sped-nfe/blob/master/docs/metodos/Manifesta.md), [sped-cte](https://github.com/nfephp-org/sped-cte), [NFE.io](https://nfe.io/docs/distribuicao-processamento-e-periodicidade/index.md)
- Provedor pago: [Focus NFe, preços](https://focusnfe.com.br/precos/), [Focus NFe, cadastro](https://doc.focusnfe.com.br/reference/criar_empresa)
- Agenda e fila: [PostgreSQL, SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [RabbitMQ](https://www.rabbitmq.com/docs/confirms), [cron](https://man7.org/linux/man-pages/man8/cron.8.html)
- Arquivos: [wiki do PostgreSQL](https://wiki.postgresql.org/wiki/BinaryFilesInDB), [TOAST](https://www.postgresql.org/docs/current/storage-toast.html)
- ERP: [Integration Database](https://martinfowler.com/bliki/IntegrationDatabase.html), [chamada remota](https://www.enterpriseintegrationpatterns.com/patterns/messaging/EncapsulatedSynchronousIntegration.html), [troca de arquivos](https://www.enterpriseintegrationpatterns.com/patterns/messaging/FileTransferIntegration.html), [camada anticorrupção](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer), [extensão lado a lado](https://learning.sap.com/courses/expanding-sap-s-4hana-using-key-user-side-by-side-extensibility/side-by-side-extensibility-in-a-nutshell), [estender o produto](https://learn.microsoft.com/en-us/dynamics365/guidance/implementation-guide/extend-your-solution-guidance-product-fo)
- Login: [OWASP, autenticação](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [OWASP, senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OpenID Connect](https://learn.microsoft.com/en-us/entra/identity-platform/v2-protocols-oidc)
