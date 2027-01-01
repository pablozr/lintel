# 0051. Uma skill faz a prova de estresse dos requisitos, com lentes escolhidas pelo código

Estado: proposta
Data: 2026-12-31

Complementa a ADR 0016 e a 0036.

## Contexto
A skill `cobertura` acha o que alguém disse e ninguém escreveu. Falta o que ninguém disse: o serviço que cai, a pessoa que não adere, o valor que entra duas vezes. Isso costuma aparecer com o sistema já em uso, quando custa mais. Pedir a um agente "o que pode dar errado?" traz uma lista longa e genérica, que a pessoa aprende a ignorar.

## Decisão
- A skill `estresse`, da etapa de requisitos, escreve no máximo cinco cartões em `requisitos/estresse.yaml`: cenário concreto, alvo, o que muda conforme a resposta e resposta sugerida. É uma chamada ao agente, só quando a pessoa pede, sem volta de revisão.
- O código escolhe até três lentes pelas palavras dos requisitos: dado pessoal chama privacidade, integração externa chama falha e repetição, dinheiro chama duplicidade e auditoria. O pre-mortem ("o projeto fracassou, por quê?") entra sempre. Se as três primeiras casarem, ficam as duas com mais requisitos.
- O alvo é o ID de um requisito que existe ou `projeto`. O código recusa o cartão com outro alvo e fica só com os cinco primeiros.
- Nenhum cartão é uma resposta válida. Não há nota de qualidade nem tabela de riscos completa.
- A avaliação vem antes da tela. Até lá, a skill fica com `etapas: []`, que a esconde do chat e a impede de rodar no app. Só o eval a libera.

## Alternativas consideradas
- Deixar o agente escolher as lentes: a escolha mudaria a cada rodada, e não daria para testar sem IA.
- Percorrer STRIDE ou HAZOP inteiros: cobre mais, mas gera dezenas de itens, a maioria sem efeito no projeto.
- Devolver ao agente o cartão recusado: gastaria outra chamada para salvar um cartão.
- Juntar com a `cobertura`: uma relê a conversa atrás do que foi dito, a outra imagina o que não foi.

## Consequências
- Cada prova gasta uma execução do agente.
- As lentes dependem de uma lista de palavras. Um projeto que fala de dinheiro ou de dado pessoal com outras palavras fica só com as lentes que casaram.
- Só um juiz por IA mede se a lacuna foi achada e se o cartão serve. A nota precisa de conferência à mão.
- Falta decidir, com a tela: onde ficam as respostas da pessoa, e o que fazer com `requisitos/estresse.yaml`, que hoje abriria uma versão nova da etapa, sem aprovação.
