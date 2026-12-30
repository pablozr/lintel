# 0048. Sistema grande abre em vistas derivadas do diagrama (complementa a 0012 e a 0042)

Estado: aceita
Data: 2026-12-30

## Contexto
Um sistema de 40 serviços num desenho só não se lê. Recolher os grupos (acima de 16 nós) não basta: abrir
um grupo devolve o desenho grande, e um arquivo sem grupos não tem o que recolher.

## Decisão
- O `diagrama.mmd` continua sendo o único modelo. As vistas saem dele por código puro
  (`system-views.ts`), sem arquivo novo, sem IA e sem copiar nome: renomear no `.mmd` muda todas.
- Valem **sempre que há grupos para separar**; com um grupo só que guarda tudo, acima de 12 nós. "Tudo de uma vez" continua à mão.
  (Revisto em 2026-12-30: antes, só acima de 12 nós. O dono do projeto pediu a Geral por grupos como entrada, em qualquer tamanho.)
  Exceção: **sem nenhum grupo, até 16 nós** o diagrama abre inteiro, porque as partes "Itens 1–9"
  leem pior que o desenho completo.
- **Geral:** cada grupo num cartão com os três primeiros itens e a contagem, os nós soltos e as setas somadas. **Detalhe de um grupo:** os nós
  dele e os vizinhos diretos de fora, mais apagados. Seta entre dois vizinhos não entra.
- **Nenhuma vista passa de 12 caixas.** Vizinhos demais se juntam pelo grupo (os maiores primeiro);
  se ainda passar, os de menos ligações vão para uma caixa "mais N", com os nomes escritos na tela
  e, na exportação, debaixo do desenho.
- O parser aceita **um nível a mais**: subgraph dentro de subgraph, e não três. Nível com itens demais é
  dividido em partes de 9, na ordem do arquivo, e a tela diz isso. Arquivo de um nível é lido como antes.
- **Posições (0042):** `posicoes.json` vale só para a vista completa, que junta o subgrupo no grupo de
  fora. Nas vistas derivadas o arraste fica desligado, com o motivo na tela.
- **Exportação:** leva a vista que está na tela, com o nome dela no nome do arquivo e no título do PDF. O
  pacote do roadmap continua com o desenho inteiro.

## Alternativas consideradas
- Um arquivo de vistas (como no LikeC4 ou no Structurizr): mais um artefato para o arquiteto manter e
  para divergir do diagrama.
- O agente escolher as vistas: resultado diferente a cada vez, e um nome copiado envelhece.
- Guardar posições por vista: a caixa de uma vista não é a mesma de outra quando vizinhos se juntam;
  fica para quando alguém pedir.
- Recolher mais grupos no mesmo desenho: não limita o tamanho quando se abre um deles.

## Consequências
- Todo diagrama com grupos abre pela Geral; caixas arrumadas à mão só aparecem em "Tudo de uma vez".
- Sem grupos no arquivo e acima de 16 nós, as partes ("Itens 1–9") não dizem nada sobre o sistema.
- A skill do arquiteto ainda não ensina o segundo nível de subgraph.
- Outro programa que leia o `.mmd` aceita subgraphs aninhados; versões antigas do Lintel os acusam como erro.
