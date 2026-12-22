# 0001. Construir uma aplicação só, com páginas montadas no servidor

Estado: aceita  
Data: 2026-12-22

## Contexto

A clínica tem quatro fisioterapeutas e uma recepção. O paciente abre um link no navegador do celular, sem instalar aplicativo (RF-01). A maioria tem de 60 a 70 anos. A recepção precisa ver as quatro agendas do dia numa tela só (RF-13). Os valores de 360 px de largura e 18 px de letra são suposições que a clínica ainda precisa aprovar (PA-14). A resposta pode mudar esses valores, não a escolha desta ADR.

## Decisão

Um único processo atende o link do paciente, as telas da equipe, os avisos do WhatsApp e o envio de lembretes. O servidor entrega o HTML pronto, com pouco JavaScript. As telas do link funcionam a partir de 360 px de largura, sem rolagem lateral nem zoom, e nenhum texto delas tem menos de 18 px. A agenda da recepção mostra os quatro fisioterapeutas lado a lado e pode recarregar de tempos em tempos.

## Alternativas consideradas

- Aplicação de página única em JavaScript com uma API separada: São duas partes para construir e publicar, e o celular baixa e executa mais código. Nenhum requisito pede uso offline ou tela muito interativa.
- Microsserviços: Trazem rede, publicação e monitoramento a mais, sem requisito que peça isso.

## Consequências

- Há um só programa para publicar e vigiar.
- Um erro grave ou uma publicação malfeita afeta o link, a equipe e os lembretes ao mesmo tempo.
- A agenda da recepção só mostra uma marcação nova quando a página é recarregada.
- Passam a ser obrigatórios o reinício automático, o alerta quando a página não responde e a volta à versão anterior se uma publicação falhar.

## Origem

Decisão D-01 da arquitetura.

**RF-01.** Quando o paciente abrir o link de agendamento, o sistema deve mostrar a tela de marcação no navegador do celular, sem pedir a instalação de aplicativo.

> Marina: "É, faz mais sentido. Esquece o aplicativo de loja, então. Vamos de link."

Marina, reunião 2026-01-12-1000 `01:43`

**RF-13.** O sistema deve mostrar à recepção a agenda dos quatro fisioterapeutas no mesmo dia, em uma única tela.

> Marina: "Ah, e a Joana precisa ver a agenda dos quatro no mesmo dia, numa tela só. Hoje ela tem quatro cadernos abertos."

Marina, reunião 2026-01-12-1000 `06:03`

**RNF-01.** As telas do link devem funcionar no celular.

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

Marina, reunião 2026-01-12-1000 `01:48`

**RNF-02.** As telas do link devem usar letra grande.

> Marina: "Mas tem que funcionar bem no celular, viu? Quase todo mundo vai abrir pelo celular. E letra grande, por favor."

Marina, reunião 2026-01-12-1000 `01:48`

**RNF-03.** As telas do link devem caber em celular com tela de 360 px de largura.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

**RNF-04.** O texto das telas do link deve ter no mínimo 18 px.

Inferido: nenhuma fala o sustenta, ver as perguntas em aberto dos requisitos.

_Gerado pelo Lintel de adrs.yaml._
