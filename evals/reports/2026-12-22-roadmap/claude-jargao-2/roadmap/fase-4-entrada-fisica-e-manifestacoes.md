# Fase 4: Entrada física e manifestações

Estado: não iniciada  
Depende de: 2  
ADRs: [0004](../adr/0004-enviar-manifestacoes-e-lancamentos-por-uma-fila-no.md), [0008](../adr/0008-usar-contas-proprias-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

O almoxarifado registra a chegada do material, o fiscal manifesta os casos de recusa, e a nota esquecida gera alerta.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-22.** Criar o registro de entrada física, com usuário e hora, e a tela em que só o almoxarifado registra.
- [ ] **T-26.** Enviar os três eventos à SEFAZ pelo executor de tarefas e mostrar na nota se cada um está pendente, enviado ou falhando.
- [ ] **T-27.** Criar a verificação diária que gera alerta para nota com ciência há mais de 30 dias e sem confirmação, e mostrar o alerta na tela.

### Onda 2

- [ ] **T-23.** Criar no banco as restrições que recusam confirmação sem entrada física e recusam desconhecimento ou operação não realizada sem um usuário do fiscal. (depois de T-22)

### Onda 3 (em paralelo)

- [ ] **T-24.** Gravar a tarefa de confirmação na mesma transação da entrada física. (depois de T-23)
- [ ] **T-25.** Criar a ação da tela em que só o fiscal manifesta desconhecimento ou operação não realizada, gravando a tarefa na mesma transação. (depois de T-23)

## Fica fora

- Alerta por e-mail. Os avisos aparecem só na tela até a PA-05 ser respondida.
- Lançamento da nota no ERP, que é a fase 5.

## Entregáveis

- Tela de entrada física do almoxarifado.
- Ações de manifestação do fiscal e lista de alertas de 30 dias.

## Pronto quando

- [ ] A entrada física de uma nota com ciência gera o envio da confirmação à SEFAZ. **Verificar:** Registrar a entrada na tela e conferir o envio em homologação, ou no serviço simulado se não houver nota de teste.
- [ ] Uma confirmação sem entrada física é recusada, e nada é enviado. **Verificar:** Teste automático que tenta gravar a confirmação direto no banco e recebe erro, sem tarefa criada.
- [ ] O fiscal envia desconhecimento e operação não realizada, e mais ninguém consegue. **Verificar:** Teste automático dos dois eventos com uma conta do fiscal, com uma do almoxarifado e sem usuário. Só a do fiscal gera tarefa.
- [ ] Nota com ciência há 31 dias e sem confirmação gera alerta, e com 30 dias não gera. **Verificar:** Teste automático da verificação diária com relógio simulado nos dois casos.

## Requisitos

### RF-07

Quando o almoxarifado registrar a entrada física de uma nota, o sistema deve enviar a confirmação da operação à SEFAZ.

**Critérios de aceite**

- Dada uma nota com ciência, quando o almoxarifado registra a entrada física, então a confirmação da operação dessa nota é enviada à SEFAZ.

### RF-08

Quando um usuário do fiscal manifestar desconhecimento ou operação não realizada, o sistema deve enviar essa manifestação à SEFAZ.

**Critérios de aceite**

- Dada uma nota analisada, quando o usuário do fiscal escolhe desconhecimento, então o sistema envia o desconhecimento à SEFAZ.
- Dada uma nota analisada, quando o usuário do fiscal escolhe operação não realizada, então o sistema envia essa manifestação à SEFAZ.

### RF-09

Se uma nota ficar com ciência e sem confirmação por mais de 30 dias, então o sistema deve gerar um alerta.

**Critérios de aceite**

- Dada uma nota com ciência há 31 dias e sem confirmação, quando o sistema verifica os prazos, então existe um alerta para essa nota.
- Dada uma nota com ciência há 30 dias e sem confirmação, quando o sistema verifica os prazos, então não existe alerta para essa nota.

### RN-02

A confirmação da operação só pode ser feita depois que o almoxarifado der a entrada física.

**Critérios de aceite**

- Dada uma nota sem entrada física registrada, quando se tenta confirmar a operação, então o sistema recusa e nada é enviado à SEFAZ.

### RN-03

Desconhecimento e operação não realizada são sempre manifestados por alguém do fiscal, nunca pelo sistema sozinho.

**Critérios de aceite**

- Nenhuma rotina automática envia desconhecimento ou operação não realizada.

## Notas para o agente

- PA-04 está aberta. A fase supõe que a confirmação sai sozinha após a entrada física. Se alguém precisar confirmar, muda a T-24.
- PA-11 está aberta. A fase supõe que o fiscal manifesta neste sistema. Confirme antes da T-25.
- PA-05 está aberta. Falta saber quem recebe o alerta de 30 dias. Até a resposta, ele aparece para o fiscal.
- A ADR 0008 supõe que a entrada física é registrada aqui. Se ela já é feita no ERP, o adaptador passa a lê-la de lá e a T-22 muda.
- Os requisitos não dizem se uma nota com desconhecimento ou operação não realizada ainda gera alerta aos 30 dias. Pergunte antes da T-27.
- Confira na NT 2020.001 os campos exigidos em cada evento, como uma justificativa.
- A confirmação tem prazo de 90 dias desde a autorização da nota.

_Gerado pelo Lintel de roadmap.yaml._
