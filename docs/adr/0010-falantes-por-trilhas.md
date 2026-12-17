# 0010. Falantes por trilhas separadas e sherpa-onnx

Estado: aceita
Data: 2026-12-14

## Contexto
O Whisper não identifica quem falou. As reuniões são online, presenciais ou híbridas. Diarização só por modelo erra mais do que separar a fonte do áudio.

## Decisão
- Gravar o microfone e o áudio do sistema (loopback do Windows via `getDisplayMedia`) em trilhas separadas.
- Online: o microfone é o usuário, e a diarização roda só na trilha do sistema.
- Presencial: só o microfone, com diarização.
- Híbrida: as duas trilhas, com diarização nas duas.
- Diarização com `sherpa-onnx-node`, local.
- Os nomes vêm da rodada de apresentação no início e de uma tela para confirmar quem é cada falante.

## Alternativas consideradas
- pyannote: melhor qualidade, mas exige Python (ADR-0002).
- Diarização só no áudio misturado: perde a informação mais confiável, que é qual fonte o áudio veio.

## Consequências
- A reunião online tem atribuição quase perfeita do usuário contra os outros.
- A qualidade da reunião presencial depende do microfone. Recomendamos um microfone de mesa.
