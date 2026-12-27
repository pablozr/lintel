# Fase 6: Roadmap e ADRs do projeto

Estado: pronta
Depende de: 5
ADRs: 0005, 0007, 0016, 0018

## Objetivo
Fechar o ciclo: da arquitetura aprovada sai um roadmap em fases e as ADRs, no **mesmo formato deste repositório**, prontos para entregar a outros devs e aos agentes de código.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Calcular o vínculo entre ADRs e falas uma vez por leitura. Em 1.000 ADRs com cinco requisitos cada e 14.400 falas, a mediana passou de 1.803 para 17,59 ms.
- [x] Resolver os links do roadmap e das ADRs com um índice por lista de documentos. Com 1.000 links válidos, a mediana passou de 161 para 2,33 ms.
- [x] Skill `adr`: uma ADR por decisão de `decisoes.yaml`, no modelo de `docs/adr/README.md`.
- [x] Skill `roadmap`: fases no modelo de `docs/roadmap/README.md` (objetivo, entra, fica fora, entregáveis, pronto quando verificável, dependências e ADRs), com o `AGENTS.md` do projeto gerado junto.
- [x] Calcular as ondas sem rever todas as tarefas a cada passo. Em uma cadeia de 5.000 tarefas, a mediana passou de 1.331 para 4,34 ms.
- [x] Tarefas em ondas: dentro de cada fase, o que pode andar em paralelo fica na mesma onda, calculado pelo grafo de dependências (como o cc-sdd e o Kiro).
- [x] Dois modos (como o BMAD): **rápido**, para projeto pequeno (uma fase e poucas ADRs), e **completo**. O app sugere pelo tamanho dos requisitos; o usuário escolhe.
- [x] Checagem automática: toda fase tem pelo menos um critério de "pronto quando", toda ADR citada existe e todo requisito aprovado aparece em alguma fase. A cadeia da ADR-0016 é percorrida nos dois sentidos: de cada ADR até a fala na reunião, e de cada requisito até a fase que o entrega.
- [x] Tela da etapa: lista de fases com dependências e ADRs com estado.
- [x] Exportar o pacote em zip (`requisitos.pdf`, `arquitetura.png`, `roadmap/`, `adr/` e `AGENTS.md`) para mandar aos outros devs. O pacote não leva áudio (ADR-0018): a origem aparece como tempo e fala citada.

## Fica fora
- Integração com Jira, Linear ou GitHub Issues (backlog).
- Estimativa de prazo.

## Entregáveis
- `skills/roadmap` e `skills/adr`.
- O eval da etapa: a cobertura de requisitos por fase e os critérios verificáveis.

## Pronto quando
- [x] Numa reunião do dataset, o pacote zip sai completo e a checagem automática passa. (2026-12-22: `npm run eval -- --etapa roadmap --agente claude --vezes 3` passou em 12 de 12, com a checagem sem apontamentos. `LINTEL_SMOKE_SAMPLE=<projeto online-2p> npm run smoke -- roadmap` deu `ok: true`: o zip saiu com `requisitos.pdf`, `arquitetura.png`, 8 ADRs, 6 fases e `AGENTS.md`, sem áudio.)
- [x] Escolhida uma ADR qualquer do pacote, dá para chegar em até 3 cliques ao trecho da reunião que a originou (e ao áudio, na máquina que gravou). (2026-12-22, no mesmo smoke: 2 cliques na primeira ADR. O tempo 01:28 abriu a fala da Marina que começa em 88,4 s, com o áudio tocando dali. No eval, todas as ADRs das 12 execuções chegam a uma fala.)
- [x] Um agente de código que recebe só o pacote consegue dizer qual fase fazer primeiro e o que fica fora dela (teste manual). (2026-12-22: uma pergunta ao CLI do Claude numa pasta só com o zip do smoke extraído, com leitura apenas e sem as configurações do usuário. Respondeu a fase 1 e os quatro itens de "Fica fora", iguais aos do arquivo da fase. Quem conferiu foi o agente que fez a fase, não uma pessoa.)

## Notas para o agente
- Este repositório é o exemplo-gabarito do formato. Copie a estrutura, não o conteúdo.
