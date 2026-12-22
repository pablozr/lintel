# Roadmap de Eval

Entrada de notas de fornecedor da Metalúrgica Fortaleza. O sistema busca NF-e e CT-e na SEFAZ, manifesta, confere NCM e CFOP e lança a nota no ERP. É uma aplicação Java com dois processos e PostgreSQL.

## Fases

- [Fase 1: Notas da SEFAZ na tela](fase-1-notas-da-sefaz-na-tela.md). O fiscal entra no sistema e vê as notas emitidas contra a matriz e a filial de Joinville, sem depender de e-mail. (não depende de outra fase; **próxima**)
- [Fase 2: Ciência automática e XML guardado](fase-2-ciencia-automatica-e-xml-guardado.md). A nota recebe ciência sem ação de ninguém, e o fiscal baixa o XML completo pela tela. (depois da 1; não iniciada)
- [Fase 3: Conferência de NCM e CFOP com fila do fiscal](fase-3-conferencia-de-ncm-e-cfop-com-fila-do-fiscal.md). O fiscal vê numa fila as notas com NCM diferente ou CFOP sem de-para e mantém a tabela de CFOP. (depois da 2; não iniciada)
- [Fase 4: Entrada física e manifestações](fase-4-entrada-fisica-e-manifestacoes.md). O almoxarifado registra a chegada do material, o fiscal manifesta os casos de recusa, e a nota esquecida gera alerta. (depois da 2; não iniciada)
- [Fase 5: Lançamento no ERP e aviso de cancelamento](fase-5-lancamento-no-erp-e-aviso-de-cancelamento.md). O fiscal lança no ERP a nota sem pendência e é avisado quando o fornecedor cancela uma nota já lançada. (depois da 3; não iniciada)
- [Fase 6: CT-e vinculado às notas](fase-6-ct-e-vinculado-as-notas.md). O fiscal vê os CT-es dos dois CNPJs e a quais notas cada frete pertence. (depois da 2; não iniciada)
- [Fase 7: Sistema em operação no servidor da empresa](fase-7-sistema-em-operacao-no-servidor-da-empresa.md). O fiscal e o almoxarifado usam o sistema no servidor da empresa, e a tela avisa quando algo para. (depois da 4 e da 5 e da 6; não iniciada)

## Como acompanhar

- Estados: não iniciada, próxima, em andamento e pronta.
- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.
- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.
- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.
- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.

_Gerado pelo Lintel de roadmap.yaml._
