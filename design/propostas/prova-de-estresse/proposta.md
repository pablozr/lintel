# Tela da prova de estresse: proposta

Estado: proposta, à espera do dono. Nada aqui está no app. A tela está em `index.html`, nesta pasta: abra no navegador. O seletor no topo leva a cada estado, nos dois temas.

## A tela

A aba Pendências dos Requisitos só pede a prova e mostra como ela está. Decidir acontece na área principal, uma situação por vez.

1. **Pedir.** "Rodar a prova", na aba Pendências. Ela roda enquanto a pessoa lê, e não abre nada sozinha quando termina.
2. **Decidir.** A situação, o que o requisito diz hoje e os dois caminhos lado a lado. Clicar num caminho já é a resposta: guarda, abre a próxima e mostra "Desfazer".
3. **Revisar.** As respostas separadas pelo efeito: mudam os requisitos, ficam para a próxima reunião, descartadas. Cada uma tem "Alterar".
4. **Levar aos requisitos.** Um pedido só ao Claude, que escreve uma versão nova para a pessoa ler antes de aprovar.

Nada é obrigatório. "Revisar" está sempre à mão, e o que ficou sem resposta vira pergunta em aberto. O trilho no alto mostra quais foram decididas, quantas faltam e qual requisito cada uma atinge.

A sugestão do Claude continua recolhida, abaixo dos caminhos. "Usar e editar" leva o texto para o campo de resposta, sem guardar.

### O que mudou por causa dos defeitos

| Defeito | Agora |
|---|---|
| Tudo em 400 px, com o documento vazio ao lado | Coluna de 720 px na área principal |
| Cartão sem título, e os fechados cortados no meio | A primeira frase da situação é o título. Nenhum texto é cortado |
| "O que muda" escondia dois caminhos num parágrafo | Dois botões de mesmo peso, sem marcar qual o Claude prefere |
| Caixa de marcar, "Não muda nada" e botão no rodapé | Um clique decide. Só a revisão leva aos requisitos |
| Não dava para saber quantas faltavam nem o que era atingido | Trilho com as situações e o texto atual do requisito em cada uma |

### Textos dos botões

| Onde | Texto | O que faz |
|---|---|---|
| Pendências | Rodar a prova / Rodar de novo | Pede a prova ao Claude |
| Pendências | Parar | Interrompe. Nada muda nos requisitos |
| Pendências | Abrir / Continuar | Vai para a primeira situação sem resposta |
| Pendências | Ver respostas | Mostra o que foi decidido, só para ler |
| Situação | (os dois caminhos) | Guarda a resposta e abre a próxima |
| Situação | Escrever outra resposta | Abre o campo, com "Salvar resposta" e "Cancelar" |
| Situação | Perguntar na próxima reunião | Vira pergunta em aberto |
| Situação | Descartar | A situação não muda nada |
| Situação | Sugestão do Claude | Abre a sugestão, com "Usar e editar" |
| Aviso | Desfazer | Volta à situação anterior, como estava |
| Barra | Requisitos | Volta ao documento. As respostas ficam |
| Barra | Revisar | Vai para a revisão, mesmo faltando situações |
| Revisão | Alterar / Responder | Abre aquela situação e volta para a revisão |
| Revisão | Levar aos requisitos | Faz o pedido ao Claude. Vira "Concluir" se todas foram descartadas, e "Tentar de novo" se falhou |

### Estados

Vazio, rodando, pronta, decidindo, revisando, levando, respondido, nenhum cartão, prova que falhou e pedido que falhou. Quando o pedido falha, a pessoa volta à revisão com as respostas guardadas.

### Teclado

Tab e Enter fazem tudo. Depois de cada resposta, o foco vai para o título da próxima situação. Com o foco na situação, `1` e `2` escolhem o caminho; os números só aparecem para quem está usando o teclado. Ctrl+Z desfaz e Ctrl+Enter salva o texto.

## A direção que perdeu

A outra direção põe cada situação ao lado do requisito que ela atinge, no próprio documento. Está no fim do seletor, para comparar. Ela tem uma vantagem real: a pessoa vê os requisitos vizinhos. Perdeu por quatro motivos:

- **Distância.** Com os cartões da demonstração, a lista tem 2.672 px numa janela que mostra 700. As cinco situações ficam espalhadas por ela, e a pessoa precisa procurar a próxima.
- **Buracos.** Cada situação tem perto de 290 px de altura, e um requisito tem perto de 100. O documento abre vãos brancos.
- **Situações sem lugar.** 7 dos 45 cartões dos relatórios atingem o projeto inteiro, não um requisito.
- **Aperto.** A situação volta a caber em 400 px, que era o primeiro defeito.

Da direção que perdeu, ficou a ideia boa: o texto do requisito aparece junto da situação.

## O que os campos atuais dão

A tela funciona com os quatro campos de hoje (`cenario`, `alvo`, `muda`, `sugestao`). Conferi com os 45 cartões em `evals/reports/2026-12-31-estresse*/`, usando a mesma função da demonstração:

| Na tela | De onde sai | Nos 45 cartões |
|---|---|---|
| Título | Primeira frase de `cenario` | Funciona em todos. O maior tem 148 letras, duas ou três linhas |
| Dois caminhos | `muda`, cortado onde começa o segundo "se" | Funciona em todos |
| Condição em destaque | O trecho de cada caminho até a primeira vírgula | Funciona em todos |
| Requisito hoje | `alvo`, procurado no documento | Em 7, o alvo é o projeto |

O corte depende de um jeito de escrever que a skill não promete: ela só pede "pelo menos duas respostas possíveis". Por isso há uma reserva. Se o texto não se dividir em dois, ele aparece inteiro, com o campo de resposta aberto (estado "texto que não se divide").

## O que pediria mudar a skill

Mudar a skill obriga a rodar o eval de novo (ADR-0014). Nada disto é preciso para começar.

| Mudança | Ganho | Custo | Recomendação |
|---|---|---|---|
| `muda` vira lista de caminhos, com `se` e `entao` | Acaba o corte de texto. Permite três caminhos | Skill, leitura do arquivo, juiz do eval e eval | Fazer junto com a Decisão 1, que já obriga o eval |
| `titulo` curto, de até 60 letras | Título de uma linha e nome no trilho, em vez do ID | O mesmo, e mais um texto que pode sair ruim | Esperar. A primeira frase já serve |

## De onde veio o gesto

São documentação e prática de outras ferramentas, não experimentos com esta tarefa. Servem para escolher o gesto, não provam que a decisão sai melhor.

| Fonte | O que aproveitei | Força aqui |
|---|---|---|
| [Prodigy](https://prodi.gy/docs/api-web-app), para anotar dados | Aceitar, rejeitar ou ignorar; desfazer sempre à mão; progresso visível | Média: o gesto é quase o mesmo, mas a tarefa é repetitiva |
| [Linear, triagem](https://linear.app/docs/triage) | Abrir o item e decidir com uma ação ou uma tecla | Fraca a média: prática |
| [GitHub, revisão de PR](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/reviewing-proposed-changes-in-a-pull-request) | Um arquivo por vez, progresso no alto e envio único no fim | Fraca a média: prática |
| [Anki](https://raw.githubusercontent.com/ankitects/anki-manual/main/src/studying.md) | Uma carta por vez e teclas de número | Fraca: outra tarefa |
| [GOV.UK, uma pergunta por página](https://design-system.service.gov.uk/patterns/question-pages/) e [conferir respostas](https://design-system.service.gov.uk/patterns/check-answers/) | Uma decisão por tela; revisão com "Alterar" em cada linha | Média: padrão público, para formulários |
| [WCAG 2.1.4](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html) e [1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) | Atalho de uma tecla só com o foco na situação; zoom sem rolar para os lados | Forte: norma |

Uma ressalva: comparar opções lado a lado pode mudar a preferência em relação a ver cada uma sozinha ([Hsee e outros, 1999](https://www.cmu.edu/dietrich/sds/docs/loewenstein/PrefRevJoint.pdf), visto só em resultado de busca). Aqui o lado a lado existe para mostrar que há dois caminhos, não porque leve à melhor escolha.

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

A situação e os dois caminhos aparecem antes, e a sugestão fica a um clique. Escrever é opcional. É a mesma linha do PR #127, que mostra a pergunta e os dois lados antes da escolha da IA.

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
