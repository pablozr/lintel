# 0042. A posição das caixas mora fora do diagrama, em `diagrama/posicoes.json`

Estado: aceita
Data: 2026-12-29

Complementa a ADR 0012.

## Contexto
O layout automático resolve quase tudo, mas quem apresenta o diagrama quer arrumar uma ou outra caixa, e a arrumação precisa sobreviver a uma nova versão do arquiteto. O Mermaid não guarda posição (ADR 0012), e o `.mmd` tem de continuar abrindo no GitHub.

## Decisão
- As posições ficam em `diagrama/posicoes.json`, na raiz do projeto, no git: versão do formato e, por direção do layout (`LR` e `TB`), um mapa de id do nó para `{x, y}`. Só entram as caixas que a pessoa moveu.
- A pasta não está no escopo de escrita de nenhuma etapa (ADR 0020). Mover uma caixa é apresentação: não cria versão da Arquitetura nem deixa a aprovada desatualizada.
- A posição é **absoluta** (nas coordenadas do layout), não um deslocamento sobre o que o elk calcularia. Quando o diagrama muda, o elk reorganiza tudo: um deslocamento somado a uma base nova levaria a caixa para um lugar que a pessoa nunca escolheu. A absoluta a deixa onde foi posta.
- O elk continua calculando a base. Uma função pura aplica as posições: os grupos crescem para conter os nós deles, o que ficaria embaixo de uma caixa posta se afasta, só as setas das caixas que saíram do lugar são refeitas, e o desenho inteiro desliza se algo ficaria em coordenada negativa. Sem posições, o desenho é o de antes.
- Soltar em cima de outra caixa, ou dentro de um grupo alheio, devolve a caixa ao lugar. Uma posição guardada que deixou de caber é ignorada ao desenhar, sem sair do arquivo.
- Enquanto a pessoa não voltar ao automático, a tela e a exportação preferem a direção em que ela arrumou, mesmo que a outra coubesse melhor.
- O arquivo é gravado logo depois de soltar. O commit acontece quando a pessoa sai do diagrama (outra etapa ou outro projeto), um por visita.
- **Com o agente trabalhando no projeto, não dá para mover.** O que aparece fora do escopo durante uma execução é desfeito e contado como erro do agente, e um cancelamento desfaz tudo o que não foi commitado. O que foi movido antes entra no commit que abre a execução.
- Um arquivo que não passa na validação, não pode ser lido ou está atrás de um link para fora do projeto vira um aviso na tela, o desenho volta ao automático e o arquivo não é sobrescrito.

## Alternativas consideradas
- Guardar a posição em comentários do `.mmd`: cada arraste criaria uma versão da Arquitetura e derrubaria a aprovação, e o agente apagaria os comentários ao reescrever o arquivo.
- Guardar dentro de `arquitetura/`: mesmo problema de versão, e o agente poderia mudar o arranjo da pessoa.
- Guardar no `.sqlite`: não acompanha o projeto no clone nem na cópia (ADR 0008).
- Deslocamento em relação ao elk: pelo motivo acima.
- Um commit por arraste: enche o histórico de um projeto com mudanças de apresentação.
- Deixar mover durante a execução, abrindo exceção no escopo: a regra da ADR 0020 passaria a depender de quem escreveu o arquivo, o que o git não diz.

## Consequências
- Uma caixa posta longe estica o grupo e o quadro.
- Depois de mudanças grandes, a posição absoluta pode ficar estranha perto do resto. "Arrumar automaticamente" resolve.
- Cada direção tem as próprias posições, e grupo recolhido não se arrasta.
- Se o app fechar com o diagrama aberto, o arquivo fica salvo sem commit até a próxima saída da tela ou execução. Um movimento feito menos de 300 ms antes de fechar pode se perder.
