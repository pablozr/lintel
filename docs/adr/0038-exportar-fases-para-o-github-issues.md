# 0038. O roadmap aprovado vai para o GitHub Issues pelo `gh`, e o marcador na issue evita duplicar

Estado: aceita
Data: 2026-12-25

Complementa a ADR 0013 e a 0016.

## Contexto
O roadmap pronto precisa chegar aonde o time trabalha. Copiar fase por fase à mão perde a ordem e as dependências, e o roadmap muda depois de exportado.

## Decisão
- O app usa o GitHub CLI (`gh`) que a pessoa já tem instalado e logado. O Lintel não guarda token.
- Só a **última versão aprovada** do roadmap vai. Cada fase vira uma issue, as tasks viram sub-issues dela, e as dependências viram "blocked by".
- A pessoa digita o repositório, vê a lista do que será criado ou atualizado e confirma. Se o repositório for público, a tela avisa antes.
- Cada issue leva no corpo um **marcador invisível** com o projeto, o ID (`fase-1`, `T-01`) e um resumo (hash) do conteúdo. Para saber o que já existe, o app lê as issues do repositório. Não há lista guardada na máquina.
- O app só escreve entre o marcador e o fim dele. O que o time escreveu fora, as caixas marcadas e as ligações com outras issues ficam. Se o conteúdo do roadmap não mudou, a issue não é reescrita, mesmo que alguém a tenha editado.
- O app nunca fecha, reabre nem apaga issue. Uma fechada que mudou, ou uma que saiu do roadmap, só aparece na lista.
- As falas das reuniões não vão. Vão o objetivo, as tasks, os critérios, os requisitos e o título das ADRs.
- O repositório escolhido fica em `projeto/github.yaml`, com um commit.

## Alternativas consideradas
- Guardar no projeto o número de cada issue: se o app cair entre criar e gravar, ou se duas pessoas exportarem, duplica.
- Achar as issues pela busca do GitHub ou por uma label: a busca demora a indexar, e a label sai com um clique.
- Falar direto com a API: exigiria pedir, guardar e renovar um token.
- Sincronizar nos dois sentidos: o roadmap aprovado deixaria de ser a fonte.

## Consequências
- Precisa do `gh` 2.102 ou mais novo, instalado e logado.
- Se alguém apagar o marcador do corpo, a próxima exportação cria outra issue.
- Ler um repositório com milhares de issues demora. Acima de 10.000 o app se recusa, porque não teria como garantir que não duplica.
- Se cair no meio, o que foi criado fica, e exportar de novo continua dali.
