# 0001. Construir uma aplicação web única, com páginas montadas no servidor

Estado: aceita  
Data: 2026-12-22

## Contexto

O paciente precisa marcar pelo navegador do celular, sem instalar aplicativo (RF-01). A maioria tem de 60 a 70 anos, e a clínica pediu letra grande (RNF-02). O sistema são formulários e uma agenda, para uma clínica com quatro fisioterapeutas. A recepção precisa ver as quatro agendas do dia numa tela só (RF-13). O tamanho mínimo da letra e a largura da tela ainda aguardam a aprovação da clínica (PA-14); até lá valem 18 px e 360 px.

## Decisão

Uma só aplicação atende o paciente, a recepção e os fisioterapeutas. O servidor monta cada página e entrega o HTML pronto ao navegador. As telas do link cabem em 360 px de largura, sem rolar para os lados e sem zoom, e nenhum texto delas tem menos de 18 px. A linguagem fica em aberto, porque nenhum requisito a define.

## Alternativas consideradas

- Aplicação de página única (SPA) com API separada: Seriam duas partes para construir e publicar, com mais JavaScript no celular. Nenhum requisito pede uso offline ou interação intensa.
- Microsserviços: Somam comunicação e operação entre serviços sem que algum requisito precise de partes separadas.
- Aplicativo de loja: O RF-01 pede marcação no navegador, sem instalação.

## Consequências

- Há um só programa para construir, publicar e vigiar.
- O paciente não instala nada, e o celular baixa pouco código.
- Se a aplicação cair, o link e as telas da clínica param juntos. É obrigatório ter alerta de queda e volta à versão anterior se uma publicação falhar.
- A agenda da recepção só mostra uma marcação nova quando a página é recarregada.
- A linguagem precisa ser escolhida antes de começar o código.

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
