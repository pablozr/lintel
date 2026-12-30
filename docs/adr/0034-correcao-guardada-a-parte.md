# 0034. A correção da transcrição fica à parte e é reaplicada pelo tempo

Estado: aceita
Data: 2026-12-25

Complementa as ADRs 0005 e 0033.

## Contexto
O modelo erra palavras e troca falantes. O erro segue para a ata, os requisitos e o código. Dá para transcrever a mesma reunião de novo, e isso reescreve `transcricao.json`: uma correção feita só nele se perderia. A nova transcrição também pode cortar as falas em outros pontos e numerar os falantes em outra ordem.

## Decisão
- `transcricao.json` e `transcricao.md` saem **já corrigidos**. Agentes e skills leem os mesmos arquivos de sempre.
- `correcoes.json`, na pasta da reunião, guarda cada correção: trilha, começo e fim da fala, o texto e o falante **originais** e o que a pessoa trocou.
- A fala corrigida mantém o começo e o fim, então a citação `[mm:ss]` da ata continua certa.
- Ao transcrever de novo, a correção volta pela trilha e pelo **tempo**, não pelo número da fala. As palavras novas dentro do trecho saem e a fala corrigida entra. O original passa a ser o que o modelo novo escreveu.
- O falante é reconhecido por quem fala nos mesmos tempos. Se a separação nova não tem ninguém correspondente, a troca não é aplicada e a notificação avisa.
- Cada correção é um commit na pasta da reunião. Pela ADR-0005, isso deixa desatualizada a ata já aprovada.
- `correcoes.json` estragado nunca é sobrescrito por uma correção: o app pede para consertar ou apagar o arquivo.
- Com os dados pessoais ocultos (ADR-0033), a cópia do agente recebe `correcoes.json` sem o texto original, e o arquivo não volta ao projeto.

## Alternativas consideradas
- Guardar só as correções e juntar na leitura: todo leitor, inclusive os agentes, teria de saber juntar.
- Editar só `transcricao.json` e confiar no git para o original: transcrever de novo apagaria a correção.
- Achar a fala pelo número ou pelo texto: os dois mudam quando o modelo ou o corte muda.

## Consequências
- Só dá para trocar para um falante que já está na reunião.
- A correção vale para uma fala. Para o mesmo erro em várias falas, "Trocar palavra" grava uma correção por fala, num commit só; nas próximas reuniões, o vocabulário do projeto trata disso.
- Quem edita `transcricao.json` à mão continua perdendo a edição ao transcrever de novo.
- A ata ainda não aprovada não ganha aviso, porque só uma etapa aprovada fica desatualizada.
