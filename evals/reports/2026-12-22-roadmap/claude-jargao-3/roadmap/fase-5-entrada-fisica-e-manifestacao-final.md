# Fase 5: Entrada física e manifestação final

Estado: não iniciada  
Depende de: 3  
ADRs: [0004](../adr/0004-enviar-manifestacoes-e-lancamentos-por-uma-fila-no.md), [0008](../adr/0008-usar-contas-proprias-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

O almoxarifado registra a chegada do material, o fiscal manifesta o que não reconhece, e nenhuma nota passa de 30 dias sem alerta.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-30.** Criar a tela em que só o almoxarifado registra a entrada física de uma nota, com quem registrou e quando.
- [ ] **T-31.** Criar no banco as restrições que recusam confirmação sem entrada física e desconhecimento ou operação não realizada sem usuário do fiscal.
- [ ] **T-34.** Criar a rotina diária que gera um alerta para cada nota com ciência há mais de 30 dias e sem confirmação, sem repetir o alerta.

### Onda 2 (em paralelo)

- [ ] **T-32.** Pôr a confirmação da operação na fila de envios na mesma transação que grava a entrada física. (depois de T-30, T-31)
- [ ] **T-33.** Criar na tela da nota as ações de desconhecimento e de operação não realizada, só para o fiscal, com o envio pela fila. (depois de T-31)
- [ ] **T-35.** Mostrar na tela a lista de alertas e o estado de cada manifestação. (depois de T-34)

## Fica fora

- Alerta por e-mail, que depende da PA-05.
- Rateio de frete na entrada do material, que depende da PA-01.

## Entregáveis

- A tela de entrada física do almoxarifado.
- As ações de manifestação do fiscal e a lista de alertas.

## Pronto quando

- [ ] A entrada física registrada pelo almoxarifado envia a confirmação da operação à SEFAZ. **Verificar:** Teste automático que registra a entrada e confere a confirmação no simulador. Repetir em homologação.
- [ ] Confirmar uma nota sem entrada física é recusado, e nada vai para a SEFAZ. **Verificar:** Teste automático que tenta pela aplicação e por um INSERT direto na fila, e espera a recusa nos dois casos.
- [ ] Desconhecimento e operação não realizada escolhidos pelo fiscal chegam à SEFAZ com o usuário registrado. **Verificar:** Teste automático que faz as duas escolhas e confere o envio no simulador e o usuário na linha da fila.
- [ ] Desconhecimento e operação não realizada sem usuário do fiscal são recusados. **Verificar:** Teste automático que tenta gravar cada um sem usuário e com uma conta do almoxarifado, e espera a recusa do banco.
- [ ] Uma nota com ciência há 31 dias e sem confirmação tem alerta, e uma com 30 dias não tem. **Verificar:** Teste automático com relógio simulado que roda a rotina para as duas notas e compara os alertas.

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

- A PA-04 está aberta. O plano segue a RF-07, com a confirmação automática após a entrada física. Se alguém precisar confirmar, muda a T-32.
- A PA-05 está aberta. Falta saber quem recebe o alerta e por onde. Até lá, ele aparece na tela.
- A PA-11 está aberta. Se o fiscal manifestar por fora do sistema, a T-33 perde a razão de existir.
- Se a entrada física for registrada no ERP, a T-30 dá lugar a uma leitura pelo adaptador do ERP, e esta fase passa a depender da fase 4.
- Os requisitos não dizem se o alerta de 30 dias vale para nota com desconhecimento ou operação não realizada. Pergunte antes da T-34.
- A manifestação final tem prazo de 90 dias, segundo as fontes da arquitetura. Confira na nota técnica vigente.

_Gerado pelo Lintel de roadmap.yaml._
