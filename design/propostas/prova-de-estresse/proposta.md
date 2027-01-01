# Tela da prova de estresse: proposta

Estado: proposta, à espera do dono. Nada aqui está no app. A tela está em `index.html`, nesta pasta: abra no navegador, nos dois temas.

## A tela

Uma seção nova na aba Pendências dos Requisitos, antes de "Próxima reunião". A pessoa já decide ali o que fazer com as falas sem requisito, e o gesto é o mesmo: marcar "Levar aos requisitos" ou dizer "Não muda nada".

- Um cartão aberto por vez. Ao decidir, o próximo abre sozinho.
- A ordem é: situação, o que muda conforme a resposta, campo de resposta e, por último, a sugestão do Claude, recolhida.
- Um pedido só ao Claude no fim, com tudo o que foi marcado. Com resposta, vira mudança no requisito. Em branco, vira pergunta em aberto, e a pauta da próxima reunião já junta essas perguntas.
- A prova só roda quando alguém pede.

## Decisão 1: onde ficam os cartões

Hoje a skill escreve em `requisitos/estresse.yaml`. A aprovação de uma etapa compara a pasta inteira com a versão aprovada. Por isso, só rodar a prova já devolve os Requisitos para "esperando você" e deixa a Arquitetura e o Roadmap aprovados como desatualizados, sem nenhum requisito ter mudado.

| | A. `projeto/estresse.yaml` (recomendada) | B. Manter em `requisitos/` |
|---|---|---|
| Aprovação | Não muda. Só cai quando uma resposta altera um requisito. | Cai a cada prova. |
| Custo | A skill precisa de permissão de escrita só para esse arquivo, como a ADR-0049 já fez com o estado atual. O caminho muda na skill, então o eval roda de novo. | Nenhum. |
| Risco | Mais uma exceção na regra de escrita. | A pessoa aprende a aprovar sem ler. |

Há um terceiro caminho, ignorar esse arquivo na comparação. Não recomendo: a pasta aprovada passaria a ter um arquivo que ninguém aprovou.

## Decisão 2: onde ficam as respostas

| | A. `projeto/respostas-estresse.yaml` (recomendada) | B. Dentro do arquivo dos cartões |
|---|---|---|
| Quem escreve | Só o app. | O app e o Claude, no mesmo arquivo. |
| Nova prova | As respostas ficam. | A skill reescreve o arquivo inteiro e pode apagar o que a pessoa escreveu. |
| Custo | O cartão não tem identificador. A resposta guarda uma cópia da situação e do requisito. | Um arquivo a menos. |

É o mesmo desenho de `projeto/falas-sem-requisito.yaml` (ADR-0036): o Claude aponta num arquivo e a decisão da pessoa fica em outro.

## Decisão 3: como citar a origem

Todo requisito cita a fala da reunião de onde saiu, ou se declara inferido e abre uma pergunta. Uma resposta escrita na tela não é fala. Há duas saídas:

- **A (recomendada para começar).** A mudança entra como inferida, com a pergunta em aberto, e a próxima reunião confirma. Não muda o formato.
- **B.** Criar a origem "resposta no app", com autor e data. É mais fiel, mas muda o formato dos requisitos e pede ADR própria.

Com A, responder não fecha o assunto: a pergunta continua aberta até alguém confirmar.

## Como responder sem atrito

A pergunta e os dois lados aparecem antes, e a sugestão fica a um clique, mesmo com o campo vazio. Escrever é opcional. É a mesma linha do PR #127, que mostra a pergunta e os dois lados antes da escolha da IA.

Não achei estudo com pessoas respondendo a lacunas de requisitos com ajuda de IA. O que existe é indireto:

| Fonte | O que mostra | Força aqui |
|---|---|---|
| [Buçinca e outros, 2021](https://arxiv.org/abs/2102.09692), resumo e resultados, 199 pessoas | Obrigar a pensar antes, inclusive com sugestão só ao clicar, reduziu parte da confiança cega na IA. As pessoas gostaram menos. | Média: experimento, mas uma tarefa só |
| [Fogliato e outros, 2022](https://arxiv.org/abs/2205.09696), resumo e trechos, 19 radiologistas veterinários | Quem respondeu antes concordou menos com a IA, estivesse ela certa ou errada. Também quis usá-la menos (nota 3,2 contra 4,2), mas essa diferença não é estatisticamente significativa. | Fraca a média: amostra pequena |
| [Ashktorab e outros, 2024](https://arxiv.org/abs/2409.08937), resumo, 34 pessoas | Obrigar a pensar nem sempre protege dos erros da IA. | Contrária à ideia |

Por isso a tela esconde a sugestão, mas não obriga a escrever.

Sobre imaginar que o projeto já deu errado:

| Fonte | O que mostra | Força aqui |
|---|---|---|
| [Mitchell e outros, 1989](https://doi.org/10.1002/bdm.3960020103), resumo | Tratar o fato como certo muda o tipo de explicação. O resumo não fala em acerto. | Fraca: laboratório, indireta |
| [Gallop e outros, 2016](https://doi.org/10.1080/19488289.2016.1240118), resumo | Equipes acharam riscos melhores assim do que com tempestade de ideias. | Média para equipes, sem dado para IA |
| [Tese da Michigan Tech, 2017](https://doi.org/10.37099/mtu.dc.etdr/374), resumo | Três experimentos. Com 52 cadetes em equipes, menos faltas do que com a avaliação militar padrão. Com 72 pessoas, sem diferença significativa no número de razões e soluções contra "pense no pior caso". Com 82 pessoas, mais razões do que com "pense no pior caso". | Mista, mais a favor do que contra; conta razões, não acerto |
| [Klein, 2007](https://hbr.org/2007/09/performing-a-project-premortem), só a parte aberta | Descreve o método para grupos. | Fraca: prática, não experimento |

O "30% a mais de acerto" que circula sobre a técnica não deve ser usado: segundo [Jason Collins](https://corporate.jasoncollins.blog/premortem), o estudo de 1989 mediu mais razões, não razões melhores.

## Antes de implementar

- Uma pessoa precisa ler os cartões. As notas até aqui são de IA (`evals/reports/2027-01-01-estresse-leitura-cega.md`).
- O estado "nenhum cartão" diz o que foi olhado. O app já calcula isso, mas ainda não entrega à tela.
