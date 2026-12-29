# 0039. A busca nas falas usa um índice FTS5 recriável, acertado com as pastas antes de cada busca

Estado: aceita
Data: 2026-12-29

Complementa a ADR 0008 e a 0024.

## Contexto
Para achar quem falou de um assunto é preciso procurar em todas as reuniões de todos os projetos. Ler cada `transcricao.json` a cada tecla não cabe no tempo, e a pasta muda sem o app saber: `git pull`, edição à mão, correção, renome, retranscrição.

## Decisão
- O índice fica no SQLite do app, com FTS5 e `unicode61 remove_diacritics 2`: acento e maiúscula não contam. É só um cache: apagar o banco e indexar de novo dá o mesmo resultado.
- Cada fala entra como a tela mostra, com o nome do falante e o texto corrigido (ADR-0034 e ADR-0010).
- Antes de cada busca, o app compara data e tamanho de `transcricao.json` e `meta.yaml` de cada reunião e relê só o que mudou. A primeira indexação começa ao abrir o app. Não há vigia de pastas.
- Cada palavra digitada vai entre aspas e aceita o resto da palavra (`desc` acha "desconto"). Todas precisam estar na mesma fala. Nada do que se digita é sintaxe do FTS5.
- O banco guarda uma cópia das falas. Ao tirar uma reunião do índice, o texto é zerado no arquivo (`secure_delete`), e não só escondido.
- O trecho mostrado é recortado pelo app, e não pelo `snippet` do FTS5.
- Projetos arquivados entram, marcados como arquivados.
- Vêm as 50 falas das reuniões mais recentes. A ordem é por data, e não por relevância.

## Alternativas consideradas
- Atualizar o índice em cada usecase que grava transcrição: não pega mudança de fora, e cada caminho novo teria de lembrar.
- Vigiar as pastas: perde o que mudou com o app fechado, então a comparação continuaria necessária.
- `snippet` do FTS5: com 200 horas, uma palavra comum como "de" passava de 600 ms.
- Busca por sentido (IA): só se a busca por palavra falhar em perguntas reais.

## Consequências
- Uma pergunta inteira ("quem falou de desconto em março?") não casa: a pessoa busca "desconto" e escolhe o período.
- O custo da conferência cresce com o número de reuniões.
- Um arquivo regravado com o mesmo tamanho e a mesma data passa despercebido.
- Uma reunião apagada da pasta só sai do banco na próxima busca ou na próxima abertura do app.
- O banco cresce cerca de 30 MB a cada 200 horas.
