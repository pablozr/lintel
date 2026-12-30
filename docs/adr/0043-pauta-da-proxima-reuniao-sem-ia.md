# 0043. A pauta da próxima reunião sai dos arquivos, sem agente, e fica fora das etapas

Estado: aceita
Data: 2026-12-29

Complementa as ADRs 0016 e 0036.

## Contexto
Antes de voltar ao cliente, a pessoa junta o que ficou em aberto. Tudo já está em arquivo: as perguntas em `requisitos.yaml`, as pendências na ata e as falas sem requisito. Depois da reunião seguinte, ela quer saber o que foi respondido.

## Decisão
- O código monta a pauta, sem chamar agente, com três fontes: `perguntas`, `## Pendências` da ata mais recente e as falas sem requisito ainda sem decisão. Linha de pendência fora do formato entra como está.
- Cada item mostra a origem, conferida na transcrição, ou "sem fala de origem".
- "Montar pauta" grava uma foto em `projeto/pauta.yaml`, num commit só dela. A pasta `projeto/` não está no escopo de escrita de etapa nenhuma (ADR-0020), então o agente não grava ali e nenhuma aprovação cai.
- A situação é calculada na leitura, e só quando há reunião transcrita mais nova que a da foto: pergunta que saiu do yaml conta como respondida, e fala que ganhou um item ou foi descartada, como resolvida. A pergunta é comparada por ID e texto, porque o ID pode ser reaproveitado.
- Sem `requisitos.yaml` legível, a situação é desconhecida, nunca respondida. O mesmo vale para a pergunta que falta quando `perguntas` está ausente ou nulo, ou tem entrada sem ID ou texto. Só uma lista legível, mesmo vazia, responde por ela.
- A fala que o cálculo deu por resolvida fica guardada no yaml e volta à pauta se o descarte for desfeito ou o item sair dos requisitos. O que a pessoa marcou como resolvido não volta pela mesma fonte. A pendência repetida na ata nova também não volta na primeira montagem depois da marca. Mais tarde, a mesma linha numa ata nova é uma cobrança nova e entra: esconder para sempre poderia perder um item em aberto.
- Pendência não se confere por código: a pessoa marca. A marca à mão vale para qualquer item e vence o cálculo.
- Montar de novo leva o que está em aberto e tira o resolvido, mesmo sem reunião nova. O que passa de 15 itens fica guardado no yaml. Se o item levado adiante foi lido agora apontando uma fala, vale a origem de agora; sem fala, a gravada fica. A linha repetida na mesma ata fica com a primeira fala. A pendência gravada sem fala também a recebe de uma linha com o mesmo texto em outra ata; a que já tem fala fica com a sua, sem trocar a primeira reunião por outra.
- "Mais nova" compara o sufixo das reuniões do mesmo minuto como número: `-10` vem depois de `-2`.
- Com `pauta.yaml` quebrado, o app não grava por cima. Sem `itens`, `de_fora`, `falas_atendidas` ou `resolvidos`, o arquivo conta como quebrado: o app sempre grava as quatro, então ele foi cortado.
- O app grava o arquivo num temporário `.lintel-tmp` ao lado e troca pelo nome, para uma queda no meio não deixar metade. O git do projeto ignora esse sufixo. Arquivo que é link, ou destino que outro programa segura no Windows, é gravado direto, como antes.
- Só arquivo que não existe conta como ausente. Com o arquivo preso por outro programa, o app tenta de novo por uma fração de segundo e então para, com o caminho no erro: nada é montado nem gravado sobre o que não foi lido. A regra é do adaptador de arquivos, então vale para todos os documentos, não só para a pauta.
- Com o agente trabalhando no projeto, montar e marcar são recusados: a mudança seria dada como dele (ADR-0020). Os dois entram numa fila por projeto, que cobre ler, gravar e fazer o commit. Decidir uma fala sem requisito e tirar um item da mudança entram na mesma fila, para não disputarem o arquivo nem o índice do git.
- Se o commit falha, repetir a marca ou a decisão tenta o commit de novo, sem criar commit vazio. Tirar da mudança desfaz o que gravou.
- A fala é identificada por reunião e tempo, sem o texto do pedido. Um pedido novo numa fala já atendida ou resolvida não vira item: o texto é escrito pelo agente, e uma simples reescrita faria voltar o que a pessoa resolveu.
- A pauta também sai em PDF, com o texto do "copiar" e a marca do modelo (ADR-0041), sem capa, seções, versão nem aprovação, porque não é documento de etapa.

## Alternativas consideradas
- Pedir a pauta a um agente: gasta assinatura e pode criar item que ninguém disse.
- Não gravar foto e listar o que está em aberto agora: não haveria como dizer o que a reunião seguinte respondeu.
- Guardar a situação no yaml: ficaria velha a cada mudança nos requisitos.

## Consequências
- Uma pergunta só reescrita pelo agente conta como respondida, e a nova redação entra ao montar de novo.
- "Respondida" quer dizer que saiu dos requisitos, não que alguém conferiu a resposta na fala.
- Pendência fica na pauta, ata após ata, até a pessoa marcar.
- Um segundo pedido na mesma fala não entra na pauta. A lista de falas sem requisito também não o garante: depois de "Criar requisito", quando um item novo cita a fala, ela sai da lista com tudo o que o agente achou nela (defeito anotado no [backlog](../roadmap/backlog.md)).
- Gravado direto (link, ou destino preso no Windows), o arquivo pode ser lido vazio ou pela metade por um instante.
- Se o destino continua preso na gravação direta, o erro que aparece é o do sistema, em inglês (`EBUSY`).
- Decidir uma fala sem requisito não é recusado com o agente trabalhando, ao contrário de montar e marcar: a decisão pode ser desfeita ou entrar no commit do agente.
- Um `pauta.yaml` cortado dentro da última lista, `resolvidos`, ainda é lido: o esquema não tem como saber que faltam linhas.
