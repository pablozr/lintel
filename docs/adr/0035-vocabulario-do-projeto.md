# 0035. O vocabulário do projeto entra na busca do Parakeet

Estado: aceita
Data: 2026-12-25

Complementa a ADR 0026.

## Contexto
O modelo erra nome de cliente, sigla e sistema ("Protheus", "NF-e"), e o mesmo erro volta em toda reunião. Corrigir fala por fala (ADR-0034) não resolve. O sherpa-onnx aceita "palavras preferidas" (hotwords): a decodificação dá pontos às palavras da lista quando o som é parecido. Isso exige `modified_beam_search`, que compara vários caminhos; hoje usamos `greedy_search`, que segue só o melhor.

## Decisão
- A pessoa escreve os termos no projeto, um por linha, até 100. Ficam em `projeto.yaml`, no campo `vocabulario`, com um commit.
- Os termos do glossário dos requisitos entram por um botão, nunca sozinhos: a pessoa vê a lista antes de salvar.
- **Sem lista, nada muda:** continua `greedy_search`, com a mesma saída e a mesma velocidade. Com lista, usamos `modified_beam_search` com 4 caminhos.
- Cada pedaço de um termo ganha peso **3**. Medimos de 1 a 4: o 4 acerta um pouco mais, mas escreveu um termo que ninguém disse.
- O modelo não traz o arquivo que divide palavras em pedaços (BPE). O app divide sozinho, pela ordem dos números do `tokens.txt`. Termo com letra que o modelo não conhece é ignorado.
- Termo com `/` ou `:` é recusado na tela, porque os dois separam a lista que vai ao modelo.
- Vale para as próximas transcrições. Uma reunião antiga muda se for transcrita de novo.

## Alternativas consideradas
- Trocar as palavras parecidas depois da transcrição: sem o áudio, não dá para saber se a troca está certa, e a pessoa teria de confirmar cada uma. Fica como plano B.
- Pedir ao agente que corrija os nomes: gasta assinatura e muda a fonte que ele depois cita.
- Usar `modified_beam_search` sempre: mais lento, sem ganho para quem não tem lista.

## Consequências
- Com lista, a transcrição demora mais. A medida está no backlog, junto da de acerto.
- A lista ajuda, não garante: boa parte dos termos falados ainda sai errada.
- O peso foi escolhido com termos em voz sintética. Com gente de verdade, pode precisar de ajuste.
- O rascunho ao vivo, do Whisper, não usa a lista; só a transcrição final.
