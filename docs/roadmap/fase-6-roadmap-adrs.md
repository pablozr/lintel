# Fase 6: Roadmap e ADRs do projeto

Estado: não iniciada
Depende de: 5
ADRs: 0005, 0007, 0016, 0018

## Objetivo
Fechar o ciclo: da arquitetura aprovada sai um roadmap em fases e as ADRs, no **mesmo formato deste repositório**, prontos para entregar a outros devs e aos agentes de código.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [ ] Skill `adr`: uma ADR por decisão de `decisoes.yaml`, no modelo de `docs/adr/README.md`.
- [ ] Skill `roadmap`: fases no modelo de `docs/roadmap/README.md` (objetivo, entra, fica fora, entregáveis, pronto quando verificável, dependências e ADRs), com o `AGENTS.md` do projeto gerado junto.
- [ ] Tarefas em ondas: dentro de cada fase, o que pode andar em paralelo fica na mesma onda, calculado pelo grafo de dependências (como o cc-sdd e o Kiro).
- [ ] Dois modos (como o BMAD): **rápido**, para projeto pequeno (uma fase e poucas ADRs), e **completo**. O app sugere pelo tamanho dos requisitos; o usuário escolhe.
- [ ] Checagem automática: toda fase tem pelo menos um critério de "pronto quando", toda ADR citada existe e todo requisito aprovado aparece em alguma fase. A cadeia da ADR-0016 é percorrida nos dois sentidos: de cada ADR até a fala na reunião, e de cada requisito até a fase que o entrega.
- [ ] Tela da etapa: lista de fases com dependências e ADRs com estado.
- [ ] Exportar o pacote em zip (`requisitos.pdf`, `arquitetura.png`, `roadmap/`, `adr/` e `AGENTS.md`) para mandar aos outros devs. O pacote não leva áudio (ADR-0018): a origem aparece como tempo e fala citada.

## Fica fora
- Integração com Jira, Linear ou GitHub Issues (backlog).
- Estimativa de prazo.

## Entregáveis
- `skills/roadmap` e `skills/adr`.
- O eval da etapa: a cobertura de requisitos por fase e os critérios verificáveis.

## Pronto quando
- [ ] Numa reunião do dataset, o pacote zip sai completo e a checagem automática passa.
- [ ] Escolhida uma ADR qualquer do pacote, dá para chegar em até 3 cliques ao trecho da reunião que a originou (e ao áudio, na máquina que gravou).
- [ ] Um agente de código que recebe só o pacote consegue dizer qual fase fazer primeiro e o que fica fora dela (teste manual).

## Notas para o agente
- Este repositório é o exemplo-gabarito do formato. Copie a estrutura, não o conteúdo.
