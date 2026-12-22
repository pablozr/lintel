# Roadmap de Entrada de notas de fornecedor

Sistema da Metalúrgica Fortaleza que busca NF-es e CT-es na SEFAZ, valida NCM e CFOP, envia manifestações e lança as notas no ERP. É uma aplicação só, com PostgreSQL, em um servidor na rede do ERP.

## Fases

- [Fase 1: Notas da SEFAZ na tela](fase-1-notas-da-sefaz-na-tela.md). As notas emitidas contra a matriz e a filial de Joinville aparecem em uma tela, sem depender de e-mail do fornecedor. (não depende de outra fase; **próxima**)
- [Fase 2: XML completo guardado no storage do ERP](fase-2-xml-completo-guardado-no-storage-do-erp.md). O sistema dá ciência sozinho, baixa o XML completo e o guarda no storage do ERP, de onde ele pode ser baixado pela tela. (depois da 1; não iniciada)
- [Fase 3: Fiscal com conta própria e tabela de CFOP](fase-3-fiscal-com-conta-propria-e-tabela-de-cfop.md). O fiscal entra com a própria conta no servidor da empresa, mantém a tabela de CFOP e vê na fila as notas com CFOP desconhecido. (depois da 2; não iniciada)
- [Fase 4: NCM conferido e nota lançada no ERP](fase-4-ncm-conferido-e-nota-lancada-no-erp.md). O fiscal lança no ERP as notas com NCM certo, e as notas com NCM divergente ficam bloqueadas na fila dele. (depois da 3; não iniciada)
- [Fase 5: Entrada física e manifestação final](fase-5-entrada-fisica-e-manifestacao-final.md). O almoxarifado registra a chegada do material, o fiscal manifesta o que não reconhece, e nenhuma nota passa de 30 dias sem alerta. (depois da 3; não iniciada)
- [Fase 6: CT-e vinculado às notas](fase-6-ct-e-vinculado-as-notas.md). Os CT-es dos dois CNPJs aparecem no sistema, ligados às NF-es que transportam. (depois da 2; não iniciada)
- [Fase 7: Aviso de nota cancelada depois do lançamento](fase-7-aviso-de-nota-cancelada-depois-do-lancamento.md). O fiscal fica sabendo quando o fornecedor cancela uma nota já lançada e decide o que fazer. (depois da 4; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
