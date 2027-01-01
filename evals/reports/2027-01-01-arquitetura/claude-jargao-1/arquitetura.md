# Arquitetura da entrada de notas

## Visão geral

O sistema é uma aplicação só, que roda em dois processos e usa um PostgreSQL. O **portal** é a tela do fiscal. O **processo de rotinas** faz o que não depende de tela: consulta a SEFAZ, guarda XML, confere a nota, lê o ERP e envia manifestações.

O almoxarifado continua dando entrada no ERP. Os XMLs ficam no storage do ERP.

## Como uma nota atravessa o sistema

1. De hora em hora, as rotinas consultam a distribuição de NF-e e a de CT-e, para a matriz e para a filial. Se há mais documentos do que cabe num lote de 50, a mesma rodada busca os lotes seguintes.
2. Chega o resumo da nota. O sistema grava a nota e o novo NSU juntos e deixa a ciência na tabela de envios pendentes.
3. A ciência vai para a SEFAZ. O XML completo chega numa consulta seguinte, com NSU novo.
4. O XML vai para o storage do ERP. Só depois o banco grava o caminho e avança o NSU.
5. O sistema compara o NCM com o cadastro do produto e busca o CFOP de entrada na tabela de-para. Se o NCM diverge ou o CFOP não está na tabela, a nota vai para a fila do fiscal. Com NCM divergente, o lançamento fica bloqueado.
6. O fiscal pede o lançamento de uma nota sem bloqueio, e as rotinas o enviam ao ERP. Este passo é suposição, porque a PA-09 está aberta.
7. O almoxarifado registra a entrada física no ERP. As rotinas leem esse registro e enviam a confirmação à SEFAZ.

**CT-e:** é vinculado às notas pelas chaves que traz. Se chega antes da nota, a chave fica guardada e o vínculo se completa quando a nota entra.

**Nota cancelada:** o cancelamento chega pela distribuição. Se a nota já foi lançada, o fiscal recebe um aviso. Lançamento, estoque e pagamento não mudam.

**Nota parada:** com mais de 30 dias de ciência e sem confirmação, a nota gera um alerta.

## O que cada decisão resolve

| Decisão | O que resolve |
|---|---|
| D-01 | O sistema fala direto com a SEFAZ, e o certificado fica na empresa. |
| D-02 | NSU e horário da próxima consulta ficam no banco, por CNPJ e por serviço. Isso evita a rejeição 656 mesmo após um reinício. |
| D-03 | O XML fica no storage do ERP, e o banco guarda o caminho e um hash para conferir o arquivo. |
| D-04 | Manifestações e lançamentos esperam numa tabela até o destino responder. |
| D-05 | A API do ERP é consultada em intervalos para produtos, entradas físicas e lançamentos. |
| D-06 | Um código e um banco, com portal e rotinas em processos separados. |
| D-07 | Alertas aparecem numa lista no portal até alguém tratar. |
| D-08 | Cada pessoa do fiscal tem seu login, e a manifestação manual registra quem a fez. |

## Pontos de atenção

- **PostgreSQL:** se parar, tudo para. Precisa de backup diário com restauração testada.
- **Processo de rotinas:** se parar, nenhuma nota entra. O portal avisa quando a última consulta passa de duas horas e quando o certificado A1 está perto de vencer.
- **Storage do ERP:** é a única cópia do XML. Precisa de backup, e uma rotina compara os arquivos com o banco.

O arquivo do certificado e a senha ficam fora do código, em locais separados e com acesso só do processo de rotinas.

## O que a pesquisa mostrou e afeta o projeto

- **Outro sistema no mesmo CNPJ pode causar a rejeição 656.** A SEFAZ conta as consultas por CNPJ, não por sistema.
- **A distribuição de NF-e não é retroativa.** O NSU só é gerado a partir da primeira consulta, e mais de 60 dias sem consultar interrompem a geração. Vale ligar a consulta de produção cedo.
- **O prazo da manifestação final caiu.** Desde 01/06/2026 são 90 dias da autorização da nota, e não mais 180. Sem manifestação, valem os efeitos da confirmação. O alerta de 30 dias ainda deixa margem.
- **Cinco anos podem não bastar.** No Código Tributário Nacional, um dos prazos conta do início do ano seguinte. Por isso, nenhuma rotina apaga XML até o contador responder a PA-10.

Limites da pesquisa: o portal da NF-e não abriu, e a NT 2014.002 foi lida numa cópia de terceiros. A nota do CT-e prevê a rejeição 656 sem dizer quanto dura o bloqueio; a proposta usa a mesma espera de uma hora.

## O que ficou de fora

- Emissão de nota de saída e SPED (RN-07).
- Rateio de frete, tolerância de valor e Simples Nacional, que dependem das perguntas PA-01, PA-02 e PA-03.
- Leitura da caixa de e-mail do fiscal: nenhum requisito pede.
- Hospedagem: a reunião não tratou disso. O servidor precisa alcançar a SEFAZ, o ERP e o storage.

## Fontes

- SEFAZ: [NT 2014.002 v1.40 (cópia)](https://www.reformatributaria.com/wp-content/uploads/2026/07/NT2014.002_v1.40-WsNFeDistribuicaoDFe-CNPJ-alfa.pdf), [NT 2015.002 v1.05](https://www.cte.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=LLSQYxGtwv0=), [Ajuste SINIEF 14/26](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2026/ajuste-sinief-14-26), [rejeição 573](https://ajuda.omie.com.br/pt-BR/articles/6612089-573-rejeicao-duplicidade-de-evento)
- Integração fiscal: [sped-nfe](https://github.com/nfephp-org/sped-nfe), [Focus NFe](https://focusnfe.com.br/produtos/manifestacao-destinatario-mde/), [preços da Focus NFe](https://focusnfe.com.br/precos/)
- Guarda: [PostgreSQL Wiki](https://wiki.postgresql.org/wiki/BinaryFilesInDB), [Ajuste SINIEF 07/05](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2005/AJ_007_05), [CTN](https://www.planalto.gov.br/ccivil_03/leis/l5172compilado.htm)
- Envios e estrutura: [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html), [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html), [MonolithFirst](https://martinfowler.com/bliki/MonolithFirst.html)
- ERP: [Async Request-Reply](https://learn.microsoft.com/en-us/azure/architecture/patterns/asynchronous-request-reply), [Shared database](https://microservices.io/patterns/data/shared-database.html)
- Avisos e segurança: [NN/g](https://www.nngroup.com/articles/indicators-validations-notifications/), [OWASP, senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP, segredos](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html), [validade do A1, ITI](https://www.gov.br/iti/pt-br/acesso-a-informacao/perguntas-frequentes/certificacao-digital)
