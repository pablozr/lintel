# Arquitetura: entrada de notas de fornecedor

## Visão geral

O sistema é um código só, em dois processos (D-01). O **web** atende o fiscal. O **worker**, um processo sem tela, consulta a SEFAZ, envia manifestações, valida notas e conversa com o ERP. Os dois usam um PostgreSQL, único banco do projeto (C-01). O XML definitivo fica no storage do ERP.

O volume citado na reunião é de cerca de 1.800 notas por mês. Um servidor com Docker Compose basta (D-08).

## Como uma nota atravessa o sistema

1. **Consulta.** A cada hora, o worker lê no banco o último NSU do CNPJ e pede à SEFAZ os documentos seguintes. Matriz e filial têm cursores separados, e NF-e e CT-e também: são quatro (D-03).
2. **Recebimento.** O lote e o novo NSU são gravados na mesma transação. Se algo falhar, nenhum dos dois é gravado (D-05).
3. **Ciência.** O resumo da nota põe a ciência na fila de envios, e o worker a envia (D-04).
4. **XML completo.** A SEFAZ o entrega depois da ciência, com um NSU novo, numa consulta seguinte. O worker o copia para o storage do ERP e confere o hash (D-05).
5. **Validação.** O worker compara o NCM com o cadastro e busca o CFOP de entrada na tabela de-para. NCM divergente ou CFOP ausente leva a nota para a fila do fiscal (D-07).
6. **Lançamento.** O fiscal pede o lançamento da nota sem pendência. O worker valida de novo e envia ao ERP (D-07).
7. **Entrada física.** O almoxarifado a registra no ERP. O worker lê esse registro e envia a confirmação à SEFAZ (D-06, D-04). O lançamento e a entrada física são independentes neste desenho, até a PA-09 ser respondida.

**CT-e.** Vem por um serviço próprio, com as chaves das NF-es dentro. O vínculo é guardado pela chave, então funciona mesmo se o CT-e chegar antes da nota. Um CT-e sem chave de NF-e aparece sem vínculo.

**Cancelamento.** Chega pela mesma distribuição. Se a nota já foi lançada, o fiscal recebe um aviso, e nada é estornado.

**Alerta de 30 dias.** Uma vez por dia, o worker procura notas com ciência há mais de 30 dias e sem confirmação.

## O que cada decisão resolve

| Decisão | Resolve |
|---|---|
| D-01 | Trabalho em segundo plano sem criar outro sistema |
| D-02 | Comunicação direta com a SEFAZ, sem mensalidade nem certificado com terceiros |
| D-03 | Uma hora entre consultas, mesmo após reinício |
| D-04 | Manifestação que não se perde quando a SEFAZ cai, e desconhecimento só por pessoa do fiscal |
| D-05 | XML no storage do ERP sem perder documento no caminho |
| D-06 | Dúvidas sobre o ERP isoladas num módulo |
| D-07 | Nota com NCM divergente não é lançada |
| D-08 | Hospedagem com poucas peças |
| D-09 | Registro de quem manifestou, lançou ou mudou a tabela de CFOP |

## Chokepoints

- **PostgreSQL:** guarda o NSU, a agenda e a fila. Precisa de backup contínuo fora do servidor e de restauração testada.
- **Worker:** é o único que fala com a SEFAZ. A tela avisa se a última consulta passar de duas horas e antes de o certificado vencer.
- **Storage do ERP:** guarda a única cópia definitiva dos XMLs. Precisa estar no backup do ERP e protegido contra exclusão.

## Cuidados ao ligar o sistema

- **Um só consumidor por CNPJ.** O bloqueio da rejeição 656 vale para o CNPJ. O sistema antigo e o ERP não podem continuar consultando a distribuição.
- **Começo do histórico.** A SEFAZ guarda os documentos por cerca de 90 dias. Para NF-e, a nota técnica diz que não há NSU retroativo para um CNPJ que não usava a distribuição. Notas anteriores à ativação podem não aparecer.
- **Prazos legais.** A ciência vale até 10 dias da autorização da nota. Desde junho de 2026, as demais manifestações têm 90 dias. Passado esse prazo sem manifestação, a lei considera a operação ocorrida, com efeito de confirmação. Uma nota que o fiscal quer recusar não pode ficar parada.

## O que ficou de fora

- Emissão de nota de saída e SPED (RN-07).
- Rateio de frete de uma nota em vários CT-es (PA-01), tolerância de valor (PA-02) e Simples Nacional (PA-03): faltam as regras.
- Envio de e-mail: os avisos ficam na tela até a PA-05 ser respondida.
- Exclusão de XML por idade: nada é apagado até o contador definir o prazo (PA-10).

## Fontes principais

- SEFAZ: [NT 2014.002, NF-e (espelho)](https://www.reformatributaria.com/wp-content/uploads/2026/07/NT2014.002_v1.40-WsNFeDistribuicaoDFe-CNPJ-alfa.pdf), [NT 2015.002, CT-e](https://www.cte.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=LLSQYxGtwv0=), [rejeição 573](https://buscadorncm.com.br/nfe/rejeicoes/573)
- Prazos: [Ajuste SINIEF 14/2026](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2026/ajuste-sinief-14-26), [resumo da NT 2020.001 v1.60](https://documentacao.senior.com.br/exigenciaslegais/noticias/federal/2026/2026-04-27-nf-e-nota-tecnica-no-2020-001-v-1-60-evento-de-manifestacao-do-destinatario)
- Guarda do XML: [Ajuste SINIEF 07/05](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ007_05), [BinaryFilesInDB](https://wiki.postgresql.org/wiki/BinaryFilesInDB)
- Fila e processos: [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html)
- ERP: [Anti-corruption Layer](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer), [IntegrationDatabase](https://martinfowler.com/bliki/IntegrationDatabase.html)
- Hospedagem e acesso: [Compose em produção](https://docs.docker.com/compose/how-tos/production/), [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

As demais fontes estão em cada decisão, em `decisoes.yaml`.
