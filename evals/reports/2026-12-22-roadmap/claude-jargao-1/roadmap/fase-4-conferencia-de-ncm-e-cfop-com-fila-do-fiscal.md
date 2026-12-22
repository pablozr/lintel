# Fase 4: Conferência de NCM e CFOP com fila do fiscal

Estado: não iniciada  
Depende de: 3  
ADRs: [0002](../adr/0002-guardar-tarefas-agenda-e-avisos-no-postgresql.md), [0005](../adr/0005-acessar-o-erp-pela-api-dele-em-um-modulo-proprio.md), [0007](../adr/0007-usar-login-proprio-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

Cada nota com XML completo é conferida sozinha, e o fiscal vê na fila as que têm problema e o motivo.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-20.** Testar no ambiente de teste do ERP a leitura de produto, a entrada de nota e a repetição da mesma entrada, e registrar o resultado no repositório.
- [ ] **T-22.** Ler do XML completo os itens da nota, com produto, NCM e CFOP de saída.
- [ ] **T-23.** Criar a tabela de-para de CFOP e a tela em que só o fiscal inclui e altera linhas, com registro no histórico.

### Onda 2 (em paralelo)

- [ ] **T-21.** Criar o módulo do ERP no processo de segundo plano, com a leitura do NCM do cadastro pela API. (depois de T-20)
- [ ] **T-24.** Isolar num só ponto do código a ligação entre o item da nota e o produto do cadastro. (depois de T-22)

### Onda 3

- [ ] **T-25.** Conferir a nota quando o XML completo chega, preencher o CFOP de entrada pela tabela e pôr na fila a nota com NCM diferente, CFOP ausente ou item sem ligação. (depois de T-21, T-23, T-24)

### Onda 4

- [ ] **T-26.** Montar a tela da fila do fiscal, com a nota, o item e o motivo de cada parada. (depois de T-25)

## Fica fora

- Lançamento no ERP e bloqueio do lançamento por NCM (RN-04), que são a fase 5.
- Liberar nota com NCM diferente. Nenhum requisito permite, e a PA-06 está aberta.
- Conferência de valor com o pedido de compra (PA-02) e tratamento do Simples Nacional (PA-03), que aguardam resposta e não têm fase.

## Entregáveis

- Tela da tabela de-para e tela da fila do fiscal.
- O registro dos testes com a API do ERP.

## Pronto quando

- [ ] Nota com NCM diferente do cadastro vai para a fila. **Verificar:** Teste automático com produto cadastrado no NCM 7318.15.00 e nota com 7318.16.00. A nota aparece na fila com esse motivo.
- [ ] O CFOP de entrada sai da tabela. **Verificar:** Teste automático com as linhas 5102 para 1102 e 6102 para 2102. Cada nota recebe o CFOP de entrada da sua linha.
- [ ] CFOP fora da tabela não é preenchido por palpite. **Verificar:** Teste automático com um CFOP de saída ausente. A nota aparece na fila, e o CFOP de entrada está vazio.
- [ ] A mudança feita pelo fiscal vale para a próxima nota. **Verificar:** Entrar como fiscal, alterar uma linha e processar uma nota com aquele CFOP de saída. Ela recebe o valor novo.
- [ ] O NCM vem do cadastro real do ERP. **Verificar:** No ambiente de teste do ERP, processar a nota de um produto conhecido e comparar o NCM mostrado na tela com o do cadastro.

## Requisitos

### RF-10

Se o NCM de um produto na nota for diferente do NCM do cadastro do produto, então o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dado um produto cadastrado com NCM 7318.15.00, quando chega uma nota desse produto com NCM 7318.16.00, então a nota aparece na fila do fiscal.

### RF-11

O sistema deve permitir que o fiscal mantenha a tabela de-para de CFOP.

**Critérios de aceite**

- Dado um usuário do fiscal, quando ele inclui ou altera uma linha da tabela, então a próxima nota com aquele CFOP de saída usa o valor novo.

### RF-12

Se o CFOP de saída da nota não estiver na tabela de-para, então o sistema deve colocar a nota na fila do fiscal.

**Critérios de aceite**

- Dado um CFOP de saída ausente da tabela, quando chega uma nota com ele, então a nota aparece na fila do fiscal, sem CFOP de entrada preenchido.

### RN-05

O CFOP de entrada sai da tabela de-para, a partir do CFOP de saída do fornecedor.

**Critérios de aceite**

- Com a linha 5102 para 1102 na tabela, uma nota com CFOP de saída 5102 recebe CFOP de entrada 1102.
- Com a linha 6102 para 2102 na tabela, uma nota com CFOP de saída 6102 recebe CFOP de entrada 2102.

## Notas para o agente

- A ADR 0005 está como proposta. Peça já a resposta sobre a API do ERP e adiante a T-20 se o acesso ao ambiente de teste chegar antes. Sem API, a decisão volta para a arquitetura.
- A ADR 0007 também está como proposta. Esta fase usa o papel fiscal dela.
- A PA-07 precisa de resposta antes da T-24: como achar o produto do cadastro a partir do item da nota. Sem ela, todo item fica sem ligação e toda nota cai na fila.
- A PA-08 está aberta. Se um CFOP de saída puder virar mais de um CFOP de entrada, a tabela da T-23 muda.
- A PA-12 pergunta se a planilha de Luciana é a carga inicial da tabela. Até a resposta, as linhas entram pela tela.
- Se o ERP não responder na conferência, a tarefa tenta de novo. Falta de resposta não é NCM diferente.

_Gerado pelo Lintel de roadmap.yaml._
