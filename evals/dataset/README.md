# Dataset do eval

As reuniões do eval (ADR-0014). Os casos, as métricas e como rodar estão em `docs/evals/README.md`.

| Caso | O que é | Pronto |
|---|---|---|
| `online-2p` | Clínica Movimento: agendamento online. Rafael e Marina pelo Teams | transcrição do roteiro |
| `presencial-3p` | Distribuidora Serra Azul: app de pedidos dos vendedores. Quatro pessoas numa sala, um microfone | transcrição do roteiro |
| `jargao` | Metalúrgica Fortaleza: entrada de NF-e de fornecedor. Rafael, Luciana e Thiago pelo Teams | transcrição do roteiro |
| `online-3p` | Instituto Mesa Farta: coletas e distribuição de um banco de alimentos. Otávio, Heloísa e Wagner pelo Meet. Veio da reserva | transcrição do roteiro |
| `online-sem-fone` | Os primeiros 5 a 10 min do roteiro do `online-2p`, sem fone | a gravar |

As demandas são inventadas, mas no tamanho e no tom de uma reunião de levantamento de verdade, com interrupções e mudanças de ideia.

## O que tem em cada caso

- `roteiro.md`: quem fala o quê. As falas em **negrito** carregam um item do gabarito.
- `checklist.yaml`: o gabarito, escrito antes de rodar qualquer agente. O campo `fala` aponta para a fala do roteiro, e `fonte` é o tempo dela na transcrição de referência.
- `meta.yaml`: o id da reunião (`reuniao:`), o modo, os participantes e `speakers`, o número de falantes em cada trilha.
- `transcricao-ref.json`: a transcrição corrigida à mão. Enquanto a reunião não é gravada, ela sai do roteiro (`transcricao: roteiro` no `meta.yaml`): uma fala por trecho, com o texto exato e tempos estimados, a cerca de 2,6 palavras por segundo. O `node scripts/roteiro-para-ref.mjs evals/dataset` só processa casos com esse marcador, gera o arquivo e preenche a `fonte` do gabarito. Isso basta para o eval da ata e dos requisitos rodar. O de transcrição precisa da gravação.

O áudio **nunca** vai para o git. O `.gitignore` já barra `*.wav`; deixe os `.wav` fora desta pasta.

## Como gravar um caso

1. Leia o roteiro com os participantes antes. Ninguém precisa decorar: o que importa é dizer o conteúdo das falas em negrito.
2. Grave pelo Lintel, num projeto de teste, no modo do caso (online com fone, presencial, online sem fone).
3. Espere a transcrição ficar pronta e dê nome aos falantes na tela da transcrição.
4. Copie o `reunioes/<id>/transcricao.json` do projeto para `evals/dataset/<caso>/transcricao-ref.json`, por cima da que saiu do roteiro, e tire o `transcricao: roteiro` do `meta.yaml`.
5. Corrija o `transcricao-ref.json` à mão, olhando o `roteiro.md` e ouvindo o áudio: as palavras, o falante de cada trecho e os nomes. Corrija o que foi **dito**, não o que estava no roteiro. Se alguém pulou ou mudou uma fala em negrito, ajuste o item do `checklist.yaml` ou tire o item, e anote no fim do roteiro.
6. Refaça a `fonte` de cada item do `checklist.yaml`, que hoje aponta para a transcrição do roteiro. Use o tempo (`mm:ss`) em que começa a fala da `fala` correspondente, como o `transcricao.md` mostra. Confira os tempos do gabarito à mão. A checagem automática de origem vale para o documento de requisitos gerado.
7. Rode `npm run eval -- --etapa ata --casos <caso>` uma vez para conferir que o caso abre.

O `speakers` do `meta.yaml` é o número real de falantes. O eval de transcrição (DER e acerto de falante) vai usar esse número quando entrar no `npm run eval`. Na gravação ele não é preciso: a referência é corrigida à mão de qualquer jeito.

## Regras do gabarito

- De 10 a 20 obrigatórios, de 3 a 5 proibidos por etapa. Em requisitos, inclua também de 1 a 3 perguntas em aberto.
- Um proibido é algo que **não** pode aparecer: uma ideia descartada na reunião, um prazo que ninguém deu, o que ficou fora do escopo.
- Não reescreva o gabarito depois de ver a saída de um agente. Se um item estiver errado, corrija o item pelo roteiro e pelo áudio, e diga no commit por quê.
