# Fase 3: Conferência de NCM e CFOP com fila do fiscal

Estado: não iniciada  
Depende de: 2  
ADRs: [0004](../adr/0004-enviar-manifestacoes-e-lancamentos-por-uma-fila-no.md), [0006](../adr/0006-acessar-o-erp-por-um-unico-modulo-adaptador.md), [0008](../adr/0008-usar-contas-proprias-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

O fiscal vê numa fila as notas com NCM diferente ou CFOP sem de-para e mantém a tabela de CFOP.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-16.** Criar o módulo adaptador e ler o NCM do cadastro de produtos pela API do ERP no ambiente de teste.
- [ ] **T-17.** Extrair do XML completo os itens da nota, com código do produto, NCM e CFOP de saída.
- [ ] **T-19.** Criar a tabela de-para de CFOP e a tela em que só o fiscal inclui e altera linhas, com registro de quem mudou e quando.

### Onda 2 (em paralelo)

- [ ] **T-18.** Comparar o NCM de cada item com o do cadastro e pôr a nota na fila do fiscal quando for diferente. Com o ERP fora do ar, a conferência espera como tarefa. (depois de T-16, T-17)
- [ ] **T-20.** Preencher o CFOP de entrada pela tabela de-para e pôr a nota na fila do fiscal, sem CFOP de entrada, quando o de saída não estiver na tabela. (depois de T-17, T-19)

### Onda 3

- [ ] **T-21.** Montar a tela da fila do fiscal, com a nota, o item e o motivo da pendência. (depois de T-18, T-20)

## Fica fora

- Lançamento da nota no ERP e o bloqueio por NCM na hora de lançar, que são a fase 5.
- Ação de liberar ou retirar uma nota da fila, que depende da PA-06.
- Crédito de ICMS de fornecedor do Simples Nacional, sem fase até a PA-03 ser respondida.

## Entregáveis

- Tela da fila do fiscal e tela da tabela de CFOP.
- Leitura do cadastro de produtos no ambiente de teste do ERP.

## Pronto quando

- [ ] Uma nota com NCM 7318.16.00 para um produto cadastrado com 7318.15.00 aparece na fila do fiscal. **Verificar:** Teste automático com esses dois códigos, que confere a nota na fila com o motivo do NCM.
- [ ] O CFOP de saída 5102 vira 1102, e o 6102 vira 2102, quando as linhas estão na tabela. **Verificar:** Teste automático com uma nota de cada CFOP.
- [ ] Um CFOP de saída ausente da tabela põe a nota na fila, com o CFOP de entrada vazio. **Verificar:** Teste automático com um CFOP que não está na tabela.
- [ ] Uma linha alterada pelo fiscal vale para a próxima nota com aquele CFOP. **Verificar:** Alterar uma linha na tela, processar uma nota de exemplo com o CFOP e conferir o valor novo.
- [ ] O almoxarifado não altera a tabela de CFOP. **Verificar:** Teste automático que envia a alteração com uma conta do almoxarifado e recebe recusa.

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

- A ADR 0006 está como proposta. Confirme que o ERP tem API de produto antes da T-16. Sem API, o plano B é troca de arquivos dentro do mesmo adaptador.
- PA-07 bloqueia a T-18. Falta saber como o item da nota encontra o produto do cadastro. Não ligue por semelhança de nome.
- PA-06 está aberta. Falta saber o que o fiscal pode fazer com a nota na fila. Até a resposta, a tela só mostra a pendência.
- PA-08 está aberta. Se um CFOP de saída puder virar mais de um de entrada, a estrutura da tabela muda. Pergunte antes da T-19.
- PA-12 está aberta. Falta saber se a planilha de Luciana será a carga inicial. Se for, acrescente a importação depois da T-19.
- Thiago ficou de dar acesso ao ambiente de teste do ERP.

_Gerado pelo Lintel de roadmap.yaml._
