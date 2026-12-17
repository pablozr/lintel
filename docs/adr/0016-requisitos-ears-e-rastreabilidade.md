# 0016. Requisitos em EARS, com critério de aceite e origem na reunião

Estado: aceita
Data: 2026-12-15

## Contexto
Requisito em texto livre ("o sistema deve ser fácil de usar") não dá para testar nem para avaliar no eval. As ferramentas de spec (cc-sdd, Kiro) escrevem requisitos em EARS e ligam cada um a critérios de aceite. Nenhum produto liga o requisito à fala que o originou ([pesquisa](../pesquisa/mercado.md#4-lacuna-de-mercado)). É o diferencial do Lintel: uma trilha que vai da fala do cliente até a decisão técnica.

## Decisão
- Todo requisito funcional usa um dos padrões EARS:
  - **ubíquo:** "O sistema deve…";
  - **evento:** "Quando <gatilho>, o sistema deve…";
  - **estado:** "Enquanto <estado>, o sistema deve…";
  - **indesejado:** "Se <condição>, então o sistema deve…";
  - **opcional:** "Onde <recurso existir>, o sistema deve…".
- Todo requisito e toda regra de negócio têm ao menos um critério de aceite verificável (dado/quando/então ou um número).
- Todo item tem `origem`: reunião, tempo e falante (`reuniao: 2026-12-10, t: 12:04, falante: Marina`). Item sem origem é marcado "inferido" e vai para "Perguntas em aberto".
- A cadeia continua:
  - cada decisão do arquiteto cita os IDs de requisito que atende;
  - cada fase do roadmap e cada ADR citam os requisitos e as decisões.
  
  A checagem automática da fase 6 percorre a cadeia nos dois sentidos.
- Os requisitos ficam em `requisitos/requisitos.yaml` (fonte) e `requisitos.md` (gerado). O PDF sai do `.md`.

## Alternativas consideradas
- Texto livre com IDs: mais natural de ler, mas não dá para checar automaticamente.
- User stories ("Como… quero… para…"): boas para backlog, ruins para regra de negócio com condição.
- Gherkin completo: verboso demais para o documento que o cliente aprova.

## Consequências
- O eval de requisitos ganha checagens determinísticas: formato EARS, critério presente e origem válida (o tempo existe na transcrição).
- O documento fica um pouco mais formal. A seção de cada requisito mostra a fala citada em marca-texto, o que ajuda o cliente a reconhecer o que disse.
- O agente precisa de exemplos bons na skill: EARS mal escrito vira burocracia.
