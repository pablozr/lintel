# Fase 3: Entrada física e manifestações por pessoas

Estado: não iniciada  
Depende de: 2  
ADRs: [0002](../adr/0002-guardar-tarefas-agenda-e-avisos-no-postgresql.md), [0003](../adr/0003-falar-direto-com-a-sefaz-em-java-com-a-biblioteca-wmixvideo.md), [0007](../adr/0007-usar-login-proprio-com-os-papeis-fiscal-e-almoxarifado.md)

## Objetivo

O almoxarifado registra a chegada e a confirmação sai para a SEFAZ. O fiscal manifesta os casos manuais e vê as notas paradas há mais de 30 dias.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-13.** Criar o login com senha guardada em Argon2id e os papéis fiscal e almoxarifado, e exigir login em todas as telas já feitas.

### Onda 2 (em paralelo)

- [ ] **T-14.** Criar um comando de administração que cria e desativa usuários e define o papel. (depois de T-13)
- [ ] **T-15.** Criar o histórico de ações, com quem fez, o que fez e quando. (depois de T-13)
- [ ] **T-19.** Criar a tabela e a tela de avisos, e a verificação diária que avisa sobre nota com ciência há mais de 30 dias e sem confirmação. (depois de T-13)

### Onda 3 (em paralelo)

- [ ] **T-16.** Criar o registro de entrada física para o almoxarifado, que grava a tarefa de confirmação da operação na mesma transação. (depois de T-15)
- [ ] **T-17.** Criar as ações de desconhecimento e de operação não realizada para o fiscal, com recusa no servidor para qualquer outro papel. (depois de T-15)

### Onda 4

- [ ] **T-18.** Enviar os três eventos à SEFAZ pelo processo de segundo plano e mostrar o resultado na nota. O envio da confirmação recusa nota sem entrada física. (depois de T-16, T-17)

## Fica fora

- Lançamento no ERP, que é a fase 5. A entrada física aqui não movimenta estoque.
- Aviso de nota cancelada, que é a fase 5.
- Aviso por e-mail, que depende da PA-05 e não tem fase.
- Login único da empresa por OpenID Connect.

## Entregáveis

- Telas de login, de entrada física, de manifestação manual e de avisos.
- Comando para criar e desativar usuários.

## Pronto quando

- [ ] A entrada física gera a confirmação da operação. **Verificar:** Em homologação, entrar como almoxarifado e registrar a entrada de uma nota com ciência. A nota passa a mostrar a confirmação aceita pela SEFAZ.
- [ ] Sem entrada física não há confirmação. **Verificar:** Teste automático que tenta confirmar pelo servidor uma nota sem entrada. O servidor recusa, e a SEFAZ simulada não recebe nada.
- [ ] O fiscal consegue manifestar desconhecimento e operação não realizada. **Verificar:** Em homologação, entrar como fiscal e manifestar um evento de cada tipo, em notas diferentes. As duas notas mostram o evento aceito e o nome de quem manifestou.
- [ ] Só o fiscal faz as manifestações manuais. **Verificar:** Teste automático que envia os dois eventos sem login e como almoxarifado. O servidor recusa os quatro pedidos, e nenhuma tarefa é criada.
- [ ] O alerta sai com mais de 30 dias, e não antes. **Verificar:** Teste automático com duas notas sem confirmação, uma com ciência há 30 dias e outra há 31. Só a de 31 dias tem aviso, e rodar a verificação de novo não cria outro.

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

- A ADR 0007 está como proposta. Antes de começar, confirme a PA-04 (se a confirmação sai sozinha após a entrada física) e a PA-11 (se a manifestação manual é feita neste sistema).
- Confirme também se a entrada física é registrada aqui ou no ERP e se a empresa tem um provedor de login. Se tiver, usá-lo é a troca recomendada.
- A PA-05 está aberta: quem recebe o alerta e por onde. Até a resposta, os avisos ficam só na tela.
- Falta o cliente dizer quem cria e desliga usuários. O comando de administração da T-14 é a opção mais simples até lá, escolhida neste roadmap.
- A arquitetura aponta um prazo oficial de 90 dias desde a autorização. Sem manifestação até lá, a operação vale como confirmada. O alerta de 30 dias não cobre esse prazo.

_Gerado pelo Lintel de roadmap.yaml._
