# Fase 4: Aviso de vencimento e descarte

Estado: não iniciada  
Depende de: 3  
ADRs: [0002](../adr/0002-guardar-os-registros-numa-fila-no-celular-ate-o-servidor.md), [0005](../adr/0005-controlar-o-estoque-por-lote-e-somar-o-saldo-das.md), [0006](../adr/0006-mostrar-o-aviso-de-vencimento-ao-abrir-o-app.md)

## Objetivo

Quem abre o app vê o que vence em até dois dias. O que se perde fica registrado com peso e motivo, e a coordenação vê o total.

## Entra

Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-26.** Calcular no servidor os lotes com saldo que vencem em até dois dias, pela data de São Paulo.
- [ ] **T-28.** Criar a rota de descarte, que exige peso e motivo, grava uma só vez por UUID e dá baixa no lote.
- [ ] **T-29.** Montar a tela de descarte no celular, com lote, peso e motivo. Mostrar o campo que falta e salvar na fila.

### Onda 2 (em paralelo)

- [ ] **T-27.** Mostrar o aviso na tela inicial de voluntários e coordenação. Sem sinal, calcular com a última cópia dos lotes e mostrar o horário dela. (depois de T-26)
- [ ] **T-30.** Marcar o descarte que chega depois de o lote já ter saído e listar os marcados para a coordenação conferir. (depois de T-28)
- [ ] **T-31.** Montar a tela com o total de quilos descartados num período escolhido. (depois de T-28)

## Fica fora

- Notificação no celular, e-mail e WhatsApp, descartados na ADR 0006.
- Aviso para lote sem validade, como o hortifruti sem etiqueta.
- Sumiço do aviso por retirada, que é conferido na fase 5.

## Entregáveis

- Tela inicial com os lotes perto de vencer.
- Tela de descarte no celular e total descartado no painel.

## Pronto quando

- [ ] Um lote com validade 20/03 não aparece no aviso em 17/03 e aparece em 18/03. **Verificar:** Teste automático com o relógio fixado nas duas datas, incluindo um horário em que São Paulo e UTC estão em dias diferentes.
- [ ] Sem sinal, o aviso aparece com o horário da última cópia. **Verificar:** Abrir o app com sinal, ligar o modo avião e abrir de novo. A tela inicial lista os lotes e mostra o horário da cópia.
- [ ] Um descarte sem peso ou sem motivo não é salvo. **Verificar:** Teste automático que tenta salvar sem cada campo e confere que a tela aponta o que falta. A rota também recusa os dois casos.
- [ ] Peso, validade e descarte feitos em modo avião ficam salvos no aparelho. **Verificar:** Em modo avião, lançar um de cada, fechar e abrir o app. Os três continuam na fila. Com o sinal de volta, cada um aparece uma vez no sistema.
- [ ] O descarte dá baixa no estoque. **Verificar:** Teste automático que descarta 10 kg de um lote de 50 kg e encontra saldo de 40 kg. Descartado o restante, o lote some do aviso.
- [ ] Dois descartes, de 10 kg e 15 kg, somam 25 kg. **Verificar:** Registrar os dois e consultar um período que os contenha. A tela mostra 25 kg.
- [ ] Um descarte de lote que já saiu é guardado e marcado. **Verificar:** Teste automático que zera o saldo de um lote, envia um descarte dele e confere o registro na lista de conferência.

## Requisitos

### RF-05

Quando o sinal de internet voltar, o sistema deve enviar os registros feitos sem conexão.

**Critérios de aceite**

- Dados três registros feitos sem internet, quando o celular volta a ter sinal, então os três são enviados sem que o voluntário digite nada de novo.
- Depois do envio, cada registro aparece uma única vez no sistema.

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

- A ADR 0005 está como proposta e depende da PA-19. A resposta pode mudar como o saldo é conferido.
- PA-05 em aberto: o aviso de dois dias não resolve o intervalo entre quinta e terça. O que vence no domingo só aparece na sexta.
- PA-06 em aberto: supõe-se que o aviso na tela basta.
- PA-18 em aberto: não se sabe o período do total descartado. A escolha de início e fim cobre semana, mês e ano.
- PA-20 em aberto: supõe-se que o descarte baixa o estoque.
- A arquitetura não diz se o descarte marcado para conferência baixa o saldo, que poderia ficar negativo. Confirmar antes da T-30.
- A arquitetura não diz se um lote já vencido e com saldo continua no aviso. Confirmar antes da T-26.

_Gerado pelo Lintel de roadmap.yaml._
