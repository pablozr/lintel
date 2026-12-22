# Fase 5: Guia do convênio e saldo de sessões

Estado: não iniciada  
Depende de: 1, 3  
ADRs: [0003](../adr/0003-conferir-saldo-da-guia-e-faltas-na-mesma-transacao-da.md), [0007](../adr/0007-dar-a-cada-pessoa-da-equipe-uma-conta-individual-com-papel.md)

## Objetivo

A recepção digita a guia, o paciente vê quantas sessões restam, e o sistema recusa a marcação sem saldo.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-32.** Criar a tela em que a recepção informa se o paciente é particular ou de convênio e digita a guia, com o número de sessões autorizadas e a validade.

### Onda 2

- [ ] **T-33.** Ligar as sessões à guia e calcular o saldo a partir delas, contando as marcadas, as realizadas e as faltas. (depois de T-32)

### Onda 3 (em paralelo)

- [ ] **T-34.** Incluir a guia na transação de marcação, travando a linha dela e recusando quando não há saldo ou, no link, quando a guia venceu. (depois de T-33)
- [ ] **T-35.** Mostrar o saldo da guia ao paciente no link e à recepção na ficha do paciente. (depois de T-33)
- [ ] **T-36.** Permitir que a recepção ajuste o efeito da falta no saldo, com o ajuste registrado e sem contador de saldo gravado. (depois de T-33)

## Fica fora

- Regras diferentes por convênio, que dependem da resposta à PA-04.
- Conexão com os sistemas dos convênios (RN-11).
- Cobrança do paciente particular (RN-09, RN-10).

## Entregáveis

- Cadastro da guia nas telas da recepção.
- Saldo visível no link e para a recepção.

## Pronto quando

- [ ] O saldo mostrado corresponde às sessões registradas. **Verificar:** Passo a passo na tela: digitar uma guia de 10 sessões, marcar 4 e abrir o saldo no link e na ficha do paciente. As duas telas mostram 6.
- [ ] Sem saldo, a marcação é recusada pelo link e pela recepção. **Verificar:** Teste automático com guia de 10 sessões e 10 usadas, que tenta marcar pelos dois caminhos. Com a guia sem uso, a primeira marcação é aceita.
- [ ] Dois pedidos simultâneos não gastam a mesma última sessão. **Verificar:** Teste automático com saldo 1 que dispara duas marcações em dias diferentes ao mesmo tempo e espera só uma gravada.
- [ ] Cancelar no prazo devolve a sessão ao saldo, e a falta não devolve. **Verificar:** Teste automático que cancela uma sessão a 24 horas e outra a 23 h 59 min e compara o saldo. Depois do ajuste da recepção, a segunda também volta.
- [ ] O link recusa guia vencida e orienta a procurar a recepção. **Verificar:** Teste automático com guia vencida e saldo disponível.
- [ ] O paciente particular marca sem guia. **Verificar:** Teste automático que marca pelo link com paciente particular.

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

- A PA-04 pede a lista dos convênios e as regras de cada um. A suposição é uma regra só para todos. Peça a lista antes da T-33.
- A PA-05 pergunta quando a sessão sai do saldo. A suposição é ao ser marcada, com devolução se cancelada no prazo.
- A PA-06 pergunta se a falta desconta sozinha. A suposição é que sim, com ajuste da recepção.
- A PA-03 pergunta se o paciente com guia vencida pode marcar como particular. A suposição é que o link recusa. O que a recepção pode fazer nesse caso não foi definido.
- A PA-15 pergunta quem vê o saldo. A suposição é o paciente e a recepção.
- A ADR 0003 não diz a que guia a sessão se liga quando o paciente tem mais de uma. Pergunte antes da T-33.

_Gerado pelo Lintel de roadmap.yaml._
