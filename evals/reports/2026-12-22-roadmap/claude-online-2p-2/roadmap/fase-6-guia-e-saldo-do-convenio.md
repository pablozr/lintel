# Fase 6: Guia e saldo do convênio

Estado: não iniciada  
Depende de: 2, 5  
ADRs: [0001](../adr/0001-montar-todas-as-telas-em-uma-unica-aplicacao-django.md), [0003](../adr/0003-calcular-saldo-da-guia-e-faltas-a-partir-das-sessoes.md)

## Objetivo

A recepção digita a guia, todos veem quantas sessões faltam, e o paciente de convênio só marca se ainda tiver sessão autorizada.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1

- [ ] **T-38.** Criar o registro da guia, com o número de sessões autorizadas e a validade, e a tela em que a recepção a digita.

### Onda 2

- [ ] **T-39.** Indicar no paciente se ele é de convênio ou particular e ligar cada sessão de convênio à guia que a autoriza. (depois de T-38)

### Onda 3

- [ ] **T-40.** Calcular pelas sessões as usadas, as restantes e as já marcadas de cada guia. (depois de T-39)

### Onda 4 (em paralelo)

- [ ] **T-41.** Conferir a guia na função de marcação. A sessão marcada reserva uma autorização, e a guia vencida ou esgotada recusa, com orientação para procurar a recepção. (depois de T-40)
- [ ] **T-42.** Mostrar as sessões restantes, com as marcadas ao lado, na tela da recepção e nas telas do link. (depois de T-40)
- [ ] **T-43.** Permitir que a recepção ajuste à mão as sessões usadas da guia, para o caso de falta no convênio, com registro de quem ajustou. (depois de T-40)

## Fica fora

- Qualquer conexão com sistema de convênio.
- Regras próprias de cada convênio, que esperam a lista da clínica (PA-04).
- A passagem automática de convênio para particular quando a guia acaba (PA-03).

## Entregáveis

- Guia digitada pela recepção e saldo visível para a recepção e para o paciente.

## Pronto quando

- [ ] Uma guia de 10 sessões com 4 usadas mostra 6 restantes, e as marcadas aparecem ao lado sem mudar esse número. **Verificar:** Teste automático com 4 sessões usadas e 1 marcada, que confere 6 restantes e 1 marcada na tela da recepção e na do link.
- [ ] Com a guia esgotada, a marcação pelo convênio é recusada. Com a guia sem uso, a primeira é aceita. **Verificar:** Teste automático com uma guia de 10 sessões e 10 usadas, e outra de 10 sem nenhuma usada ou marcada.
- [ ] A última sessão da guia não é gasta duas vezes. **Verificar:** Teste automático com duas marcações simultâneas do mesmo paciente, em dias diferentes, com uma só autorização livre. Só uma é gravada.
- [ ] Cancelar uma sessão marcada devolve a autorização. **Verificar:** Teste automático que marca a última autorização, cancela com mais de 24 horas e marca de novo com sucesso.
- [ ] O ajuste da recepção muda o saldo. **Verificar:** Na tela da guia, acrescentar uma sessão usada por ajuste e conferir que as restantes caem em 1.
- [ ] O saldo não depende de sistema de convênio. **Verificar:** Rodar os testes da guia sem acesso à internet. Todos passam.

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

- A PA-05 pergunta se a sessão é descontada ao marcar ou ao acontecer. Até a resposta, a marcada reserva uma autorização, mas não baixa o número de restantes.
- A PA-06 pergunta se a falta desconta sozinha. Até a resposta, a falta não entra nas usadas, e a recepção ajusta à mão.
- A PA-03 pergunta o que fazer com a guia vencida. Até a resposta, o paciente procura a recepção. Também falta definir se a validade é conferida no dia da marcação ou no dia da sessão. Confirme com a clínica antes de T-41.
- A PA-04 pede a lista de convênios e as regras de cada um. Se vier antes da fase, confira se a guia precisa de mais campos.
- A PA-15 pergunta quem vê o saldo. Até a resposta, a recepção e o paciente veem.
- Antes de abrir aos pacientes, a recepção precisa digitar as guias em uso, com as sessões já gastas entrando pelo ajuste manual.

_Gerado pelo Lintel de roadmap.yaml._
