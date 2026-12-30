# 0020. Cada etapa só escreve na sua pasta

Estado: aceita
Data: 2026-12-17

Complementa a ADR-0005 e a ADR-0008.

## Contexto
O agente de cada etapa trabalha na pasta do projeto inteira (ADR-0005) e lê as etapas anteriores. Nada impede, por exemplo, o agente de requisitos de "corrigir" a ata já aprovada. Isso quebraria a regra de que a etapa seguinte só usa a versão aprovada da anterior, sem ninguém notar.

## Decisão
- Cada etapa declara as pastas em que pode escrever: `ata/` para a ata, `requisitos/` para os requisitos, `arquitetura/` para o arquiteto, `roadmap/`, `adr/` e `AGENTS.md` para a última. O resto do projeto é só leitura.
- A regra é aplicada em duas camadas:
  - **no provedor**, quando ele suporta (permissões de escrita do Claude Agent SDK, sandbox do Codex e do OpenCode);
  - **no app, sempre**: antes do commit, o diff da execução é conferido. Arquivo alterado fora do escopo é revertido, e a execução termina com erro mostrando o que o agente tentou mudar.
- O usuário pode editar qualquer arquivo à mão. A regra vale só para o agente.

## Alternativas consideradas
- Confiar na skill ("não altere outras pastas"): o agente às vezes ignora.
- Só a permissão do provedor: cada um tem um modelo diferente, e o OpenCode pode não ter. A checagem no diff vale para os três.
- Copiar as entradas para uma pasta temporária: duplica arquivos e complica o `cwd`.

## Consequências
- Uma etapa aprovada só muda por ação do usuário ou pela própria etapa, e a marca "desatualizada" (ADR-0005) continua confiável.
- O teste de contrato do `AgentPort` ganha um caso: escrever fora do escopo é revertido.

## Nota (2026-12-30)
A ADR-0049 abre uma exceção por skill: `estado-atual`, na etapa Arquitetura, só escreve em `atual/`, e roda numa pasta temporária com a cópia filtrada do repositório.
