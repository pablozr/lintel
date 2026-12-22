# Fase 5: Lançamento no ERP e aviso de cancelamento

Estado: não iniciada  
Depende de: 3  
ADRs: [0004](../adr/0004-enviar-manifestacoes-e-lancamentos-por-uma-fila-no.md), [0006](../adr/0006-acessar-o-erp-por-um-unico-modulo-adaptador.md), [0008](../adr/0008-usar-contas-proprias-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

O fiscal lança no ERP a nota sem pendência e é avisado quando o fornecedor cancela uma nota já lançada.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-28.** Acrescentar ao adaptador o lançamento da nota e a consulta que diz se a nota já existe no ERP.
- [ ] **T-29.** Criar a ação de lançar na tela, só para o fiscal e só para nota sem pendência, gravando a tarefa de lançamento.
- [ ] **T-32.** Ler o evento de cancelamento recebido da SEFAZ, marcar a nota como cancelada e criar o aviso para o fiscal quando ela já foi lançada.

### Onda 2

- [ ] **T-30.** Executar a tarefa de lançamento, conferindo o NCM de novo antes do envio e conferindo no ERP se a nota já existe antes de repetir. (depois de T-28)

### Onda 3

- [ ] **T-31.** Mostrar na nota se o lançamento está pendente, feito, bloqueado por NCM ou falhando. (depois de T-29, T-30)

## Fica fora

- Estorno do lançamento, do estoque ou do pagamento. O fiscal decide e age no ERP.
- Conferência de valor com o pedido de compra, sem fase até a PA-02 ser respondida.
- Bloqueio de nota lançada direto no ERP, que passa por fora deste sistema.

## Entregáveis

- Lançamento pela tela no ambiente de teste do ERP.
- Aviso de nota cancelada na tela do fiscal.

## Pronto quando

- [ ] Uma nota sem pendência lançada pelo fiscal aparece no ERP. **Verificar:** Lançar uma nota de exemplo pela tela e localizá-la no ambiente de teste do ERP.
- [ ] Uma nota com NCM diferente do cadastro não é lançada, mesmo se o cadastro mudou depois da primeira conferência. **Verificar:** Teste automático que muda o NCM no ERP simulado entre a ação na tela e o envio. O ERP não recebe a nota.
- [ ] Uma queda logo após o envio não lança a nota duas vezes. **Verificar:** Teste automático que interrompe o processo depois do envio, reinicia e confere um só lançamento no ERP simulado.
- [ ] O cancelamento de uma nota lançada gera um aviso que identifica a nota, e nada muda no ERP. **Verificar:** Teste automático que processa o evento, confere o aviso com a chave da nota e confere que o ERP simulado não recebeu nenhuma chamada de escrita.

## Requisitos

### RF-15

Se o fornecedor cancelar uma nota já lançada, então o sistema deve avisar o fiscal.

**Critérios de aceite**

- Dada uma nota já lançada, quando o sistema recebe da SEFAZ o cancelamento dela, então o fiscal recebe um aviso que identifica a nota.

### RN-04

Nota com NCM diferente do NCM do cadastro do produto não pode ser lançada.

**Critérios de aceite**

- Dada uma nota com NCM diferente do NCM do cadastro do produto, quando se tenta lançá-la, então o sistema bloqueia o lançamento.

### RN-06

Nota cancelada depois do lançamento nunca é estornada automaticamente; o fiscal decide o que fazer.

**Critérios de aceite**

- Dada uma nota lançada, quando chega o cancelamento dela, então o lançamento, o estoque e o pagamento programado ficam como estavam até o fiscal agir.

## Notas para o agente

- A ADR 0006 está como proposta. Confirme que o ERP tem API de lançamento antes da T-28.
- PA-09 está aberta. A fase supõe que alguém do fiscal lança. Se o lançamento for automático, muda a T-29. Se só puder ocorrer depois da entrada física, esta fase passa a depender da fase 4.
- PA-05 está aberta. O aviso de cancelamento fica só na tela até a resposta.
- PA-06 define como uma nota sai da fila. Sem a resposta, só pode ser lançada a nota que nunca teve pendência.

_Gerado pelo Lintel de roadmap.yaml._
