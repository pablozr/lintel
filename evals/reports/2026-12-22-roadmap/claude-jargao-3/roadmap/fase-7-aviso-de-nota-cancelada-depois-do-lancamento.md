# Fase 7: Aviso de nota cancelada depois do lançamento

Estado: não iniciada  
Depende de: 4  
ADRs: [0001](../adr/0001-construir-uma-aplicacao-so-com-telas-e-rotinas-de-fundo.md), [0006](../adr/0006-isolar-a-conversa-com-o-erp-em-um-adaptador-proprio.md)

## Objetivo

O fiscal fica sabendo quando o fornecedor cancela uma nota já lançada e decide o que fazer.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-42.** Processar os eventos de cancelamento da distribuição, inclusive os já gravados desde a fase 1, e marcar a nota como cancelada.

### Onda 2

- [ ] **T-43.** Criar um aviso para o fiscal quando a nota cancelada já estiver lançada, com a chave e o fornecedor, sem repetir o aviso. (depois de T-42)

### Onda 3

- [ ] **T-44.** Mostrar o aviso na tela do fiscal, com acesso à nota. (depois de T-43)

## Fica fora

- Estorno automático de lançamento, estoque ou pagamento. O sistema nunca faz.
- Aviso por e-mail, que depende da PA-05.
- Emissão de nota de saída e SPED, que não fazem parte do projeto.

## Entregáveis

- O aviso de cancelamento na tela do fiscal.

## Pronto quando

- [ ] O cancelamento de uma nota já lançada gera um aviso que identifica a nota. **Verificar:** Teste automático que lança uma nota, entrega o cancelamento pelo simulador e confere um aviso com a chave dela.
- [ ] O cancelamento não muda nada no ERP. **Verificar:** Teste automático que confere zero chamadas de escrita ao ERP simulado. No ambiente de teste do ERP, comparar lançamento, estoque e pagamento antes e depois.
- [ ] O sistema entregue não tem função de emitir nota de saída nem de gerar SPED. **Verificar:** Percorrer todas as telas e a lista de rotas e conferir que nenhuma faz isso.

## Requisitos

### RF-15

Se o fornecedor cancelar uma nota já lançada, então o sistema deve avisar o fiscal.

**Critérios de aceite**

- Dada uma nota já lançada, quando o sistema recebe da SEFAZ o cancelamento dela, então o fiscal recebe um aviso que identifica a nota.

### RN-06

Nota cancelada depois do lançamento nunca é estornada automaticamente; o fiscal decide o que fazer.

**Critérios de aceite**

- Dada uma nota lançada, quando chega o cancelamento dela, então o lançamento, o estoque e o pagamento programado ficam como estavam até o fiscal agir.

### RN-07

O projeto cobre só a entrada de notas; emissão de nota de saída e SPED ficam fora.

**Critérios de aceite**

- O sistema entregue não tem função de emitir nota de saída nem de gerar SPED.

## Notas para o agente

- A ADR 0006 está como proposta. Esta fase depende da fase 4, que espera as respostas sobre o ERP.
- A PA-05 está aberta. Falta saber por onde chega o aviso. Até lá, ele aparece na tela.
- Os requisitos não dizem o que fazer com nota cancelada antes do lançamento. Pergunte se o sistema deve impedir que ela seja lançada.
- O cancelamento pode chegar enquanto o lançamento está na fila. O aviso também precisa sair quando a nota passa a lançada depois de cancelada.

_Gerado pelo Lintel de roadmap.yaml._
