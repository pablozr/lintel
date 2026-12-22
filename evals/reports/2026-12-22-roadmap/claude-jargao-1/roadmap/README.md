# Roadmap de Eval

Entrada de notas de fornecedor da Metalúrgica Fortaleza. O sistema busca NF-e e CT-e na SEFAZ para a matriz e a filial de Joinville, manifesta, confere NCM e CFOP, lança no ERP e guarda os XMLs no storage do ERP. É um código só em Java, com dois processos e PostgreSQL.

## Fases

- [Fase 1: Notas da SEFAZ na tela](fase-1-notas-da-sefaz-na-tela.md). As notas emitidas contra a matriz e a filial de Joinville aparecem numa tela, buscadas na SEFAZ de hora em hora. (não depende de outra fase; **próxima**)
- [Fase 2: Ciência automática e XML completo no storage](fase-2-ciencia-automatica-e-xml-completo-no-storage.md). O sistema manifesta ciência sozinho, recebe o XML completo e o deixa no storage do ERP, pronto para baixar pela tela. (depois da 1; não iniciada)
- [Fase 3: Entrada física e manifestações por pessoas](fase-3-entrada-fisica-e-manifestacoes-por-pessoas.md). O almoxarifado registra a chegada e a confirmação sai para a SEFAZ. O fiscal manifesta os casos manuais e vê as notas paradas há mais de 30 dias. (depois da 2; não iniciada)
- [Fase 4: Conferência de NCM e CFOP com fila do fiscal](fase-4-conferencia-de-ncm-e-cfop-com-fila-do-fiscal.md). Cada nota com XML completo é conferida sozinha, e o fiscal vê na fila as que têm problema e o motivo. (depois da 3; não iniciada)
- [Fase 5: Lançamento no ERP e aviso de cancelamento](fase-5-lancamento-no-erp-e-aviso-de-cancelamento.md). O fiscal lança no ERP a nota sem divergência e é avisado quando o fornecedor cancela uma nota já lançada. (depois da 4; não iniciada)
- [Fase 6: CT-e ligado às notas](fase-6-ct-e-ligado-as-notas.md). Os CT-es dos dois CNPJs aparecem no sistema, cada um ligado às notas que transporta. (depois da 2; não iniciada)
- [Fase 7: Operação em produção](fase-7-operacao-em-producao.md). O sistema roda no servidor da empresa, avisa quando algo para e pode ser recuperado de um backup. (depois da 5 e da 6; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
