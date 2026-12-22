# Fase 3: Aviso de vencimento e descarte

Estado: não iniciada  
Depende de: 2  
ADRs: [0001](../adr/0001-usar-um-app-web-instalavel-que-grava-primeiro-no-celular.md), [0002](../adr/0002-enviar-os-registros-por-uma-fila-com-identificador-unico.md), [0004](../adr/0004-controlar-o-estoque-por-lote-e-somar-o-saldo-a-partir-dos.md), [0006](../adr/0006-calcular-o-aviso-de-vencimento-ao-abrir-a-tela.md)

## Objetivo

Quem abre o app ou o painel vê o que vence em até dois dias. O que se perde é registrado com peso e motivo, e a coordenação vê o total descartado.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-18.** Criar a consulta dos lotes com saldo cuja validade está a dois dias ou menos, calculada na hora.
- [ ] **T-21.** Criar no app a tela de descarte, que exige lote, peso e motivo, mostra o campo que falta e grava no celular.
- [ ] **T-22.** Receber o descarte no servidor, com chave única no UUID, gravar o movimento de saída e marcar a diferença quando ele passar do saldo.

### Onda 2 (em paralelo)

- [ ] **T-19.** Mostrar o aviso na primeira tela do painel. (depois de T-18)
- [ ] **T-20.** Mostrar o aviso na primeira tela do app, usando sem sinal a última lista de lotes recebida e a data do celular. (depois de T-18)
- [ ] **T-23.** Mostrar no painel os descartes com peso e motivo, o total de quilos descartados e a lista de diferenças para revisar. (depois de T-22)

## Fica fora

- Notificação no celular, e-mail ou WhatsApp, que dependem de PA-06.
- Aviso para lote "sem data", que segue só na lista própria.
- Aviso com outra antecedência para o que vence entre a quinta e a terça, em aberto (PA-05).
- Baixa por retirada, que é a fase 4.

## Entregáveis

- O aviso na primeira tela do app e do painel.
- A tela de descarte no app e o total descartado no painel.

## Pronto quando

- [ ] Um lote com saldo e validade 20/03 aparece no aviso em 18/03 e não aparece em 17/03. **Verificar:** Teste automático da consulta com as duas datas fixadas, no fuso de São Paulo.
- [ ] Sem sinal, o app mostra o aviso com a última lista recebida. **Verificar:** Abrir o app com sinal e um lote que vence em dois dias, ligar o modo avião, reabrir o app e ver o lote no aviso.
- [ ] Descarte sem peso ou sem motivo não é salvo, e a tela mostra o campo que falta. **Verificar:** Teste automático da tela e da rota, com um caso para cada campo ausente.
- [ ] Um descarte feito em modo avião fica salvo e sobe uma única vez. **Verificar:** Registrar o descarte em modo avião, fechar e abrir o app, voltar o sinal e conferir uma linha no painel.
- [ ] Descartes de 10 kg e 15 kg mostram o total de 25 kg, e o saldo dos lotes diminui no mesmo valor. **Verificar:** Teste automático que grava os dois descartes e compara o total e os saldos.
- [ ] Um descarte de 12 kg em um lote com 10 kg é gravado e aparece na lista de diferenças. **Verificar:** Teste automático que envia o descarte e confere o movimento gravado e a marca de diferença.

## Requisitos

### RF-06

Quando faltarem dois dias para um alimento vencer, o sistema deve emitir um aviso de vencimento.

**Critérios de aceite**

- Dado um alimento no galpão com validade 20/03, quando chega o dia 18/03, então o sistema emite o aviso desse alimento.
- Dado o mesmo alimento, no dia 17/03 ainda não há aviso.

### RF-07

Quando um alimento for descartado, o sistema deve registrar o peso e o motivo do descarte.

**Critérios de aceite**

- Dado um alimento vencido, quando o descarte é registrado com peso e motivo, então os dois dados ficam gravados.
- Dado um descarte sem peso ou sem motivo, quando alguém tenta salvar, então o sistema não salva e mostra o campo que falta.

### RF-15

O sistema deve mostrar o total de quilos descartados.

**Critérios de aceite**

- Dados dois descartes registrados, de 10 kg e 15 kg, quando Heloísa consulta o total dos dois, então o sistema mostra 25 kg.

### RNF-01

O sistema deve aceitar, sem conexão com a internet, os registros de peso, validade e descarte feitos no galpão.

**Critérios de aceite**

- Com o celular em modo avião, o voluntário lança um peso, uma validade e um descarte, e os três registros ficam salvos no aparelho.
- Dado um registro salvo sem internet, quando o aplicativo é fechado e aberto de novo ainda sem sinal, então o registro continua lá.

## Notas para o agente

- A ADR 0006 está como proposta. Falta saber quem recebe o aviso e por qual canal (PA-06).
- A ADR 0004 está como proposta. A baixa pelo descarte é suposição (PA-20).
- O período do total descartado está em aberto (PA-18). Até a resposta, mostre a soma de todos os descartes.
- A consulta do aviso usa o saldo do lote. Com isso, a retirada da fase 4 tira o lote do aviso sem mudar esta parte.

_Gerado pelo Lintel de roadmap.yaml._
