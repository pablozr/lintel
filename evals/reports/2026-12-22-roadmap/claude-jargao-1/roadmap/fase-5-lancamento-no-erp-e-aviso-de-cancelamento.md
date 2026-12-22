# Fase 5: Lançamento no ERP e aviso de cancelamento

Estado: não iniciada  
Depende de: 4  
ADRs: [0002](../adr/0002-guardar-tarefas-agenda-e-avisos-no-postgresql.md), [0005](../adr/0005-acessar-o-erp-pela-api-dele-em-um-modulo-proprio.md), [0007](../adr/0007-usar-login-proprio-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

O fiscal lança no ERP a nota sem divergência e é avisado quando o fornecedor cancela uma nota já lançada.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-27.** Criar a ação de lançar, só para o fiscal, que grava a tarefa de lançamento e mostra a nota como "enviando".
- [ ] **T-28.** Conferir de novo o NCM e o CFOP no processo de segundo plano, logo antes do envio, e devolver à fila a nota com divergência.
- [ ] **T-31.** Tratar o cancelamento que chega pela distribuição, marcar a nota como cancelada e criar o aviso ao fiscal se ela já foi lançada.

### Onda 2

- [ ] **T-29.** Enviar a nota pela API do ERP, reconhecer pela chave um lançamento repetido e gravar o resultado. (depois de T-28)

### Onda 3

- [ ] **T-30.** Mostrar na nota o resultado do lançamento e manter como pendente a nota sem resposta do ERP. (depois de T-27, T-29)

## Fica fora

- Estorno de lançamento, de estoque ou de pagamento. O fiscal decide e age no ERP.
- Lançamento automático sem o fiscal, que depende da PA-09.
- Rateio de frete, que depende da PA-01.
- Tolerância de valor (PA-02) e Simples Nacional (PA-03), que aguardam resposta.

## Entregáveis

- Uma nota lançada no ambiente de teste do ERP a partir da tela.
- Aviso de cancelamento na tela de avisos.

## Pronto quando

- [ ] Uma nota sem divergência é lançada no ERP. **Verificar:** Entrar como fiscal, mandar lançar e abrir o ambiente de teste do ERP. A nota está lá uma vez, com o CFOP de entrada da tabela.
- [ ] Nota com NCM diferente não é lançada. **Verificar:** Teste automático que muda o NCM do cadastro depois da primeira conferência e manda lançar. O ERP simulado não recebe a nota, e ela volta para a fila.
- [ ] Sem resposta do ERP, a nota não aparece como lançada. **Verificar:** Teste automático com o ERP simulado fora do ar. A nota fica pendente e é lançada uma só vez quando ele volta.
- [ ] Repetir a tarefa não duplica o lançamento. **Verificar:** No ambiente de teste do ERP, executar duas vezes a tarefa da mesma nota. Existe um só lançamento para a chave.
- [ ] O cancelamento de uma nota lançada avisa o fiscal e não muda mais nada. **Verificar:** Teste automático que recebe o cancelamento de uma nota lançada. Existe um aviso com a chave da nota, e o ERP simulado não recebe nenhuma chamada.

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

- As ADRs 0005 e 0007 estão como propostas. A PA-09 precisa de resposta antes da T-27: quem manda lançar e se é antes ou depois da entrada física.
- A PA-06 está aberta: o que o fiscal pode fazer com a nota na fila. Até a resposta, a nota só é lançada depois que o cadastro ou a tabela for corrigido.
- A PA-05 está aberta. O aviso de cancelamento fica só na tela.
- O pior caso é o ERP gravar e a resposta se perder. Use o que a T-20 mostrou sobre repetição pela chave.
- Confira na nota técnica da SEFAZ o formato em que o cancelamento chega antes da T-31. Trate também os cancelamentos que a fase 1 já guardou.
- Os requisitos só falam de nota cancelada depois do lançamento. Pergunte ao cliente se a cancelada antes dele deve ter o lançamento bloqueado.

_Gerado pelo Lintel de roadmap.yaml._
