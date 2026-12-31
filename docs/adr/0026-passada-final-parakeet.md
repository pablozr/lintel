# 0026. Passada final com o Parakeet via sherpa-onnx, num processo isolado (substitui em parte a 0009)

Estado: aceita; o rascunho ao vivo substituído pela 0050
Data: 2026-12-18

## Contexto
A ADR-0009 pôs o whisper.cpp na passada final e deixou o Parakeet via sherpa-onnx como alternativa a medir. A medida veio: no Ryzen 5 5600G, só a transcrição (sem eco e sem diarização), sobre as reuniões de teste e o FLEURS em português:

- O Parakeet TDT 0.6b v3 int8 foi cerca de 11 vezes mais rápido que o large-v3-turbo q8_0.
- A qualidade ficou parecida. Ele foi melhor no microfone e no inglês misturado ao português, e um pouco pior na grafia de nomes próprios e na trilha da chamada.
- O Parakeet perde frases em trechos longos depois de uma troca de idioma. Isso aconteceu com janelas de 15 s e 28 s, e não com as de 8 s.
- Um corte seco a cada 8 s, no meio da fala, subiu o WER no FLEURS de 4,9% para 5,8%.

O binding nativo, recusado na 0009 porque um crash derruba o app, já roda isolado na diarização (ADR-0015): um `utilityProcess` que cai sozinho e é aberto de novo.

## Decisão
- O Parakeet TDT 0.6b v3 int8 do sherpa-onnx (`OfflineRecognizer`, `nemo_transducer`) transcreve a passada final.
  - Ele roda num `utilityProcess` de prioridade baixa, como a diarização.
  - O modelo vai para `%APPDATA%/Lintel/modelos`, baixado arquivo por arquivo do Hugging Face e conferido pelo sha256.
- O Silero VAD do whisper.cpp continua planejando as janelas (ADR-0015).
- Dentro de cada janela, o áudio vai ao Parakeet em pedaços de até 10 s.
  - O corte cai no silêncio entre duas falas.
  - Uma fala mais longa que 10 s é cortada no ponto mais quieto a partir de 4 s.
- Os tempos por palavra saem dos tokens do Parakeet. Um token que começa com espaço abre palavra.
- O idioma não é forçado: o modelo é multilíngue e detecta o idioma sozinho, o que ajuda no inglês misturado.
- O whisper.cpp continua no rascunho ao vivo (small). Ele também continua nos checkpoints de passadas que começaram com um modelo do Whisper.
- O benchmark da primeira transcrição mede só o small, para decidir se o ao vivo liga. A passada final não depende mais da máquina.

## Alternativas consideradas
- Continuar com o turbo: leva perto de 10 min só no Whisper para uma reunião de 1 h, e o benchmark baixa 874 MB para medi-lo.
- O `parakeet-cli` do whisper.cpp: o binário oficial roda, mas os tempos por palavra e o corte por silêncio teriam de ser feitos por fora. Um binário compilado aqui, sem assinatura, foi bloqueado pelo Smart App Control do Windows.
- O Parakeet na GPU (CUDA): o binário oficial falhou sem mensagem, e o público-alvo não tem GPU dedicada.
- Pedaços fixos de 8 s: perdem palavras no corte.

## Consequências
- A passada final de 1 h cai de cerca de 20 min para algo entre 10 e 12 min nesta máquina. O gargalo passa a ser a diarização.
- O download da passada final cai de 874 MB (turbo) para 671 MB.
- A primeira transcrição ainda baixa o small (190 MB) para o benchmark do ao vivo.
- Nomes próprios podem sair com grafia pior. O eval da fase 4 vai dizer se isso pesa na ata.
- Cada janela de até 10 min abre um processo e carrega o modelo, cerca de 2,5 s.
- O `transcricao.json` passa a ter `modelo: parakeet`.
