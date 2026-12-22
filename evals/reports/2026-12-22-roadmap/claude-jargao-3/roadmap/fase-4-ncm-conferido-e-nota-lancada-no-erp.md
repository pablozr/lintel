# Fase 4: NCM conferido e nota lançada no ERP

Estado: não iniciada  
Depende de: 3  
ADRs: [0004](../adr/0004-enviar-manifestacoes-e-lancamentos-por-uma-fila-no.md), [0006](../adr/0006-isolar-a-conversa-com-o-erp-em-um-adaptador-proprio.md)

## Objetivo

O fiscal lança no ERP as notas com NCM certo, e as notas com NCM divergente ficam bloqueadas na fila dele.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-24.** Criar o adaptador do ERP com duas operações, ler o NCM do cadastro de produtos e enviar um lançamento, e um ERP simulado para os testes.

### Onda 2 (em paralelo)

- [ ] **T-25.** Implementar no adaptador a leitura do NCM pela interface oficial do ERP. (depois de T-24)
- [ ] **T-26.** Implementar no adaptador o envio do lançamento pela interface oficial do ERP. (depois de T-24)
- [ ] **T-27.** Comparar o NCM de cada item da nota com o do cadastro e pôr a nota na fila do fiscal, com os dois códigos, quando forem diferentes. (depois de T-24)
- [ ] **T-29.** Enviar os lançamentos da fila pelo adaptador, com nova tentativa se falhar, e marcar a nota como lançada quando o ERP aceitar. (depois de T-24)

### Onda 3

- [ ] **T-28.** Criar na tela da nota o pedido de lançamento, que grava a linha na fila de envios e recusa nota com NCM divergente. (depois de T-27)

## Fica fora

- Aviso de nota cancelada depois do lançamento, que é a fase 7.
- Bloqueio de lançamento feito direto no ERP. Impedir isso exige configurar o ERP.
- Tolerância de valor contra o pedido de compra e regras do Simples Nacional, que dependem da PA-02 e da PA-03.

## Entregáveis

- O adaptador ligado ao ambiente de teste do ERP.
- O lançamento pedido na tela e gravado no ERP de teste.

## Pronto quando

- [ ] Um produto cadastrado com NCM 7318.15.00 que chega em uma nota com NCM 7318.16.00 põe a nota na fila do fiscal. **Verificar:** Teste automático com o ERP simulado que confere a fila e o motivo. Repetir no ambiente de teste do ERP.
- [ ] A tentativa de lançar uma nota com NCM divergente é bloqueada, e nada vai para o ERP. **Verificar:** Teste automático que chama a rota de lançamento e confere a recusa, a fila de envios vazia e nenhuma chamada ao ERP simulado.
- [ ] Uma nota sem divergência é lançada no ERP a pedido do fiscal. **Verificar:** No ambiente de teste, pedir o lançamento na tela e conferir a nota dentro do ERP.
- [ ] Com o ERP fora do ar, o lançamento espera na fila e sai uma vez só quando ele volta. **Verificar:** Teste automático que desliga o ERP simulado, pede o lançamento, religa e conta um lançamento.

## Requisitos

### RF-10

Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dado um produto cadastrado com NCM 7318.15.00, quando chega uma nota desse produto com NCM 7318.16.00, então a nota aparece na fila do fiscal.

### RN-04

Nota com NCM diferente do NCM do cadastro do produto não pode ser lançada.

**Critérios de aceite**

- Dada uma nota com NCM diferente do NCM do cadastro do produto, quando se tenta lançá-la, então o sistema bloqueia o lançamento.

## Notas para o agente

- A ADR 0006 está como proposta. As tarefas T-25, T-26 e T-28 só começam com a resposta sobre qual é o ERP, qual é a interface oficial dele e quem lança a nota.
- A PA-07 está aberta. Sem uma ligação entre o item da nota e o produto do cadastro, a T-27 não funciona em produção.
- A PA-09 está aberta. A arquitetura supõe que o fiscal pede o lançamento na tela. Se ele for automático, muda a T-28.
- Nenhuma decisão diz se uma nota sem CFOP de entrada pode ser lançada. Pergunte ao cliente junto com a PA-06, antes da T-28.
- Se as respostas demorarem, as fases 5 e 6 podem andar antes, porque não dependem desta.
- Uma queda depois do envio pode repetir o lançamento. Descubra como a interface do ERP reconhece um lançamento repetido.
- Guarde na nota o estado "lançada". A fase 7 usa.

_Gerado pelo Lintel de roadmap.yaml._
