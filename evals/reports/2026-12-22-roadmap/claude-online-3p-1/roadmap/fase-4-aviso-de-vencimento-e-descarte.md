# Fase 4: Aviso de vencimento e descarte

Estado: não iniciada  
Depende de: 3  
ADRs: [0002](../adr/0002-entregar-o-app-do-voluntario-como-pwa-com-dados-no.md), [0003](../adr/0003-identificar-cada-registro-com-um-uuid-e-reenviar-a-fila-ate.md), [0004](../adr/0004-controlar-o-estoque-por-lote-com-historico-de-movimentacoes.md), [0006](../adr/0006-calcular-o-aviso-de-vencimento-ao-abrir-o-sistema.md)

## Objetivo

Quem abre o sistema vê o que está perto de vencer. O que foi jogado fora fica registrado, e Heloísa vê o total.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-27.** Criar a consulta dos lotes com saldo que vencem em até dois dias, com a data de São Paulo.
- [ ] **T-29.** Criar a rota de descarte, que exige peso e motivo e baixa o saldo na mesma transação, com a linha do lote bloqueada.

### Onda 2 (em paralelo)

- [ ] **T-28.** Mostrar os lotes do aviso na primeira tela do app e na do painel. (depois de T-27)
- [ ] **T-30.** Tratar o descarte maior que o saldo. Ele é gravado inteiro, o saldo vai a zero e a diferença aparece no painel para conferência. (depois de T-29)
- [ ] **T-31.** Montar a tela de descarte, que mostra o campo que falta, usa a fila e funciona sem internet. (depois de T-29)
- [ ] **T-32.** Mostrar no painel os descartes registrados e o total em quilos. (depois de T-29)

## Fica fora

- Aviso por WhatsApp, e-mail ou notificação, descartado na ADR 0006.
- Aviso para lote sem validade, como o de hortifruti.
- Baixa do estoque pela retirada, que é a fase 6.

## Entregáveis

- A primeira tela do app e do painel com os lotes perto de vencer.
- O registro de descarte e o total descartado.

## Pronto quando

- [ ] O aviso aparece dois dias antes do vencimento, e não antes. **Verificar:** Teste automático com um lote de validade 20/03. Em 17/03 ele não está no aviso, e em 18/03 está.
- [ ] O dia do aviso segue São Paulo, e não o fuso do servidor. **Verificar:** Teste automático com o relógio em 17/03 às 23h de São Paulo, quando já é 18/03 em UTC. O lote de 20/03 ainda não aparece.
- [ ] Lote descartado por inteiro sai do aviso. **Verificar:** Teste automático que descarta todo o saldo de um lote em aviso e confere que ele some da consulta.
- [ ] Descarte sem peso ou sem motivo não é salvo. **Verificar:** Na tela, tentar salvar sem cada um dos campos e ver qual falta. Teste automático confere a mesma recusa na rota.
- [ ] O total descartado soma os registros. **Verificar:** Teste automático com descartes de 10 kg e 15 kg. A consulta mostra 25 kg.
- [ ] Descarte acima do saldo é gravado inteiro e deixa a diferença à vista. **Verificar:** Teste automático que descarta 12 kg de um lote com 10 kg. O descarte fica com 12 kg, o saldo com zero e a diferença com 2 kg.
- [ ] O descarte é aceito sem internet. **Verificar:** Em modo avião, registrar um descarte, fechar e abrir o app e depois ligar a internet. O descarte aparece uma vez no painel.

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

- As ADRs 0004 e 0006 estão como propostas. Confirme antes de começar: PA-06 (quem recebe o aviso e por onde) e PA-20 (o descarte baixa o estoque).
- Se o aviso precisar chegar por mensagem, a ADR 0006 muda e entra um serviço de envio.
- PA-05 em aberto: o que vence no domingo só aparece na sexta, sem retirada antes de vencer.
- PA-18 em aberto: não se sabe por qual período mostrar o total. Até a resposta, mostre o total de todos os descartes.
- A arquitetura não diz se o lote já vencido continua no aviso. Sugestão para confirmar com o cliente é mantê-lo visível até o saldo zerar, para alguém descartá-lo.
- A data atual precisa poder ser trocada nos testes. A fase 6 usa o mesmo recurso.

_Gerado pelo Lintel de roadmap.yaml._
