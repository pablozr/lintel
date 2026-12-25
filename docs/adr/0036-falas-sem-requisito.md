# 0036. Uma skill acha as falas sem requisito, e a pessoa decide cada uma

Estado: aceita
Data: 2026-12-25

Complementa a ADR 0016.

## Contexto
Todo requisito cita a fala de onde saiu. Faltava o caminho de volta: saber o que alguém pediu e ninguém escreveu. Dizer se um requisito "atende" uma fala exige entender o sentido, então o código sozinho não resolve.

## Decisão
- A skill `cobertura`, da etapa de requisitos, percorre cada transcrição em blocos de umas 20 falas e escreve `requisitos/cobertura.yaml`: a fala e o pedido em uma frase. Ela roda quando a pessoa pede, nunca sozinha.
- O app confere que cada fala existe e devolve os erros ao agente uma vez. Fala que não existe não aparece na tela.
- O agente só aponta. Na tela, a pessoa marca "Criar requisito" ou "Não é requisito".
- As decisões ficam em `projeto/falas-sem-requisito.yaml`, fora da pasta da etapa. Assim, descartar uma fala não derruba a aprovação dos requisitos.
- "Criar requisito" vira um pedido só no chat, com todas as falas marcadas. A fala sai da lista quando um item a mais passa a citá-la.
- Fala descartada não volta quando a busca roda de novo.

## Alternativas consideradas
- Listar toda fala que nenhum requisito cita: é barato, mas a maior parte da conversa não é pedido, e uma fala com dois pedidos passaria por atendida.
- Comparar por semelhança de texto (embeddings): "exportar o relatório" e "mandar o relatório por e-mail" ficam parecidos e são pedidos diferentes.
- Deixar com a skill `revisor`: ela confere se os itens estão certos. Procurar o que falta pede ler tudo de novo, e rodaria em toda volta de revisão.

## Consequências
- Cada busca gasta uma execução do agente, que relê as reuniões inteiras.
- A busca grava na pasta de requisitos, então abre uma versão nova, ainda sem aprovação. Decidir sobre as falas não abre.
- Transcrever a reunião de novo muda os tempos. As falas da lista que não baterem viram aviso, e é preciso procurar de novo.
- Um requisito escrito pelo chat, sem passar pela lista, só tira a fala dela na busca seguinte.
- Na dúvida, a skill inclui. A lista terá itens que não são requisito: descartar leva um clique, e um pedido perdido ninguém mais procura.
