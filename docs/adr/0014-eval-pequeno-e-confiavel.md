# 0014. Eval pequeno com gabarito escrito antes

Estado: aceita
Data: 2026-12-14

## Contexto
A qualidade das etapas depende de skills, modelos e agentes que mudam. Sem medição, uma mudança de prompt pode piorar tudo sem ninguém ver. Um dataset grande é caro de montar e de rodar com assinatura.

## Decisão
- Um dataset de 3 reuniões reais ou encenadas, de 10 a 20 min cada (online, presencial e uma com jargão técnico).
- Gabaritos escritos à mão **antes** de ver qualquer saída de agente: transcrição corrigida e checklists de fatos obrigatórios e de proibidos.
- Métricas determinísticas sempre que possível. Juiz LLM só para checar item a item, citando o trecho, e calibrado contra uma revisão humana na primeira rodada.
- Cada caso roda 3 vezes, porque os agentes variam.
- Roda sob demanda (`npm run eval`), não no CI. É obrigatório ao mudar uma skill ou trocar de modelo.
- Detalhes em `docs/evals/README.md`.

## Alternativas consideradas
- Nenhum eval, só olhar no olho: não pega regressão.
- Benchmark público: não mede o domínio nem o português das reuniões reais.

## Consequências
- Confiança suficiente para decidir com 3 casos, sabendo que eles não pegam tudo. O dataset cresce quando aparecer um erro real que ele não cobria.
- Montar o dataset dá umas 4 a 6 horas de trabalho manual, a maior parte transcrevendo e escrevendo checklists.
