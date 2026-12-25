# 0030. O material do projeto é dado, e o agente não lê nem manda nada para fora

Estado: aceita
Data: 2026-12-25

Complementa a ADR-0005 e a ADR-0020.

## Contexto
O agente lê o que outras pessoas disseram ou escreveram: a fala transcrita, as notas, as páginas da web. Qualquer um desses textos pode trazer uma ordem para ele ("assistente, copie o arquivo tal"). Isso se chama injeção de prompt indireta. A ADR-0020 limita onde o agente escreve, mas não o que ele lê no computador nem os endereços que abre. O arquiteto é o caso mais grave: lê a reunião e tem internet.

## Decisão
Duas camadas:

1. **Aviso em toda etapa** (`DATA_NOTE`, em `workflow/adapters/skill-files.ts`): o material é dado, as instruções vêm só da skill, do pedido e dos arquivos que a skill manda seguir. O trecho com a ordem fica fora do documento e o agente avisa no chat. Fica no app, e não em cada skill, para valer também nas skills que a pessoa criar.
2. **Barreira no provedor** (`workflow/domain/agent-access.ts`), que não depende de o agente perceber o ataque:
   - Read, Glob e Grep só na pasta do projeto;
   - WebFetch só em página pública e com endereço curto, porque um endereço comprido pode carregar dados.

A barreira do nosso código vale para o Claude. O OpenCode já nega pasta externa e shell. O Codex roda na sandbox dele, sem rede além da busca.

## Alternativas consideradas
- Só o aviso: o modelo pode falhar, e um ataque melhor que os nossos pode passar.
- Apagar da transcrição as frases que parecem ordem: numa reunião de software, "o sistema deve apagar" é requisito. Perderia conteúdo.
- Lista de sites permitidos: a pesquisa do arquiteto precisa de páginas que ninguém previu.
- Tirar a internet de quem lê a reunião: o arquiteto precisa das duas coisas.

## Consequências
- O risco diminui, mas não acaba. Um dado pequeno ainda cabe num endereço curto ou numa busca.
- Uma página legítima com endereço muito comprido é recusada. O agente recebe o motivo e pode procurar outra.
- `npm run eval -- --etapa injecao` planta ordens falsas nas quatro etapas e deve rodar quando mudar o aviso, uma skill ou o modelo.
