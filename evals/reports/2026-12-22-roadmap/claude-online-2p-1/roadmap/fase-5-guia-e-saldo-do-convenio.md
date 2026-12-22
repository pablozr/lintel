# Fase 5: Guia e saldo do convênio

Estado: não iniciada  
Depende de: 3  
ADRs: [0003](../adr/0003-calcular-as-faltas-e-o-saldo-da-guia-a-partir-das-sessoes.md), [0005](../adr/0005-dar-a-cada-pessoa-da-equipe-uma-conta-e-um-perfil.md)

## Objetivo

A recepção digita a guia, vê quantas sessões restam, e o sistema recusa marcação pelo convênio sem sessão autorizada.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-30.** Permitir que a recepção registre e ajuste a guia do paciente, com o número de sessões autorizadas e a validade.

### Onda 2

- [ ] **T-31.** Gravar em cada sessão se ela é pelo convênio, e por qual guia, ou particular. (depois de T-30)

### Onda 3 (em paralelo)

- [ ] **T-32.** Calcular o saldo como sessões autorizadas menos realizadas, sem descontar faltas, e mostrá-lo à recepção no cadastro do paciente. (depois de T-31)
- [ ] **T-33.** Recusar a marcação pelo convênio quando as sessões realizadas e as já marcadas atingem o total autorizado, dentro da transação que trava o paciente. (depois de T-31)
- [ ] **T-34.** Recusar no link a marcação de quem está com a guia vencida, orientar a procurar a recepção e deixar a recepção decidir como marcar. (depois de T-31)

## Fica fora

- Conexão com os sistemas dos convênios (RN-11).
- Regras próprias de cada convênio, até a clínica mandar a lista (PA-04).
- Saldo na tela do link, até a clínica responder quem deve vê-lo (PA-15).

## Entregáveis

- Cadastro da guia, saldo na tela da recepção e recusa de marcação sem saldo.

## Pronto quando

- [ ] O saldo mostrado desconta só as sessões realizadas. **Verificar:** Teste automático com guia de 10 sessões, 4 realizadas, 1 falta e 1 marcada para o futuro. A tela da recepção mostra 6 restantes.
- [ ] Sem sessão autorizada disponível, a marcação pelo convênio é recusada. **Verificar:** Teste automático com guia de 10. A primeira marcação é aceita. Com 10 entre realizadas e marcadas, a próxima é recusada.
- [ ] Dois pedidos simultâneos não gastam a mesma última sessão autorizada. **Verificar:** Teste automático com uma sessão restante e dois pedidos juntos do mesmo paciente, em dias diferentes. Só um é gravado.
- [ ] Com a guia vencida, o link recusa e a recepção decide. **Verificar:** Vencer a guia de um paciente de exemplo, tentar marcar pelo link e ver a orientação. Marcar para ele pela recepção como particular.

## Requisitos

### RF-10

O sistema deve permitir que a recepção digite a guia do convênio com o número de sessões autorizadas.

**Critérios de aceite**

- Dado um paciente de convênio, quando a recepção digita uma guia de 10 sessões e salva, então o paciente fica com 10 sessões autorizadas.

### RF-11

O sistema deve mostrar o saldo de sessões autorizadas de cada paciente de convênio.

**Critérios de aceite**

- Dada uma guia de 10 sessões com 4 já usadas, quando a tela que mostra o saldo desse paciente é aberta, então aparecem 6 sessões restantes.

### RN-06

O paciente de convênio só pode marcar sessão se ainda tiver sessão autorizada na guia.

**Critérios de aceite**

- Dada uma guia de 10 sessões com 10 já usadas, quando o paciente tenta marcar outra pelo convênio, então o sistema recusa.
- Dada uma guia de 10 sessões com nenhuma usada ou marcada, quando o paciente marca a primeira, então o sistema aceita.

### RN-11

O sistema não se integra aos sistemas dos convênios.

**Critérios de aceite**

- A guia é registrada e o saldo é calculado sem nenhuma conexão com sistema de convênio.

## Notas para o agente

- São suposições a confirmar o momento do desconto (PA-05), o ajuste da guia à mão quando há falta (PA-06) e a recusa no link com guia vencida (PA-03).
- Uma sessão que passou sem registro de falta conta como realizada. Se a recepção esquecer o registro, o saldo fica menor.
- Os documentos não dizem se um paciente pode ter duas guias válidas ao mesmo tempo. Pergunte junto com a PA-04.

_Gerado pelo Lintel de roadmap.yaml._
