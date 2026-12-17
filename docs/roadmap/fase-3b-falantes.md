# Fase 3b: Falantes e impressão de voz

Estado: não iniciada
Depende de: 3a
ADRs: 0010, 0015, 0018, 0019
Guia: `docs/guias/diarizacao.md` (leia antes de começar)

## Objetivo
Saber quem falou cada palavra, com nome, nos três modos de reunião, e não pedir ao usuário para nomear as mesmas pessoas toda semana.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [ ] Diarização com `sherpa-onnx-node` na trilha que tem várias vozes (o sistema no modo online, o microfone no presencial, as duas no híbrido), num `utilityProcess` que reinicia sozinho se cair. Roda depois do cancelamento de eco e do VAD da 3a.
- [ ] Número de falantes passado ao clustering quando conhecido (rodada de apresentação ou `meta.yaml`); senão, o limiar de distância.
- [ ] Alinhamento por palavra: cada palavra recebe o falante de maior sobreposição. Fala sobreposta fica marcada.
- [ ] Impressão de voz: ao nomear um falante, o centroide é salvo em `%APPDATA%/Lintel/vozes.sqlite`, **um por pessoa e por canal** (ADR-0019). Na reunião seguinte, o nome vem sugerido por similaridade cosseno, e na faixa de dúvida o app pergunta. Confirmações abaixo do limiar alto não atualizam o centroide.
- [ ] Gerenciar vozes: listar e apagar uma a uma.
- [ ] Tela para dar nome aos falantes ("Falante 2 = Ana"), com sugestões vindas da rodada de apresentação e das vozes salvas.
- [ ] Redução de ruído (GTCRN do sherpa-onnx) atrás de uma opção, desligada até o eval mostrar ganho.
- [ ] A diarização é um job da ADR-0021: retoma depois de fechar o app.
- [ ] Conjunto de calibração das vozes: 10 a 20 vozes de colegas, gravadas pelo Teams e pelo microfone de mesa, para fixar os limiares (separado das 3 reuniões do eval).

## Fica fora
- Alinhamento forçado com wav2vec2 (backlog, ADR-0015).
- Nomes pelo indicador de quem fala no Teams (backlog, ADR-0019).

## Entregáveis
- O port `Diarizer` e o port `VoiceStore`, com adapters reais e falsos.
- `evals/vozes/` com os pares de calibração e um relatório dos limiares escolhidos.

## Pronto quando
- [ ] Uma reunião presencial de 10 min com 3 pessoas gera pelo menos 3 falantes distintos.
- [ ] Numa segunda reunião com as mesmas pessoas, os nomes vêm sugeridos sem o usuário digitar, e o acerto de falante fica dentro da meta do eval.
- [ ] No conjunto de calibração, nenhum nome errado fica acima do limiar alto.
- [ ] Matar o processo da diarização no meio não derruba a gravação nem a UI, e o job retoma.

## Notas para o agente
- Trocar a diarização por outra técnica deve ser só um adapter novo de `Diarizer`. Se precisar mexer em caso de uso, o port está errado.
- Embedding de voz é dado biométrico: nunca grave em pasta de projeto nem em log.
