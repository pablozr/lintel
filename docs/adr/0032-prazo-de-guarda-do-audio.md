# 0032. O áudio tem prazo por projeto, e o app só apaga com confirmação

Estado: aceita
Data: 2026-12-25

Complementa a ADR-0018, que só permitia apagar o áudio de uma reunião por vez.

## Contexto
O áudio guarda a voz de clientes e cresce sem limite. Há empresas que exigem apagá-lo depois de um tempo. Mas apagar não tem volta: sem o áudio, não dá para ouvir a reunião nem refazer a transcrição com um modelo melhor.

## Decisão
- O prazo é de cada projeto e fica no `projeto.yaml`, em `apagarAudioAposDias`. Sem o campo, ou com um valor que não seja um número inteiro de dias, o áudio nunca vence. Esse é o padrão.
- O prazo conta do fim da reunião. Vencido, o áudio **não some sozinho**: a etapa Reunião avisa, o app lista o que vai apagar e só apaga depois do botão.
- Só entra na lista a reunião com a transcrição pronta e no disco. Sem ela, o áudio é a única cópia do que foi dito.
- Na hora de apagar, o main refaz a lista e apaga só o que a pessoa viu e ainda está vencido.
- Ficam a transcrição, as notas e a ficha.

## Alternativas consideradas
- Apagar sozinho no vencimento: cumpre o prazo sem ninguém lembrar, mas um prazo errado destrói gravações sem aviso.
- Um prazo para o app inteiro: cada cliente tem a sua regra.
- Mandar para a Lixeira: o áudio continuaria no computador, contra o motivo do prazo.

## Consequências
- Se ninguém abrir o projeto, o áudio vencido continua lá.
- O prazo vai junto no git: quem clonar o projeto recebe o mesmo.
- As cópias feitas antes (ADR-0031) continuam com o áudio, e cabe à pessoa apagá-las.
