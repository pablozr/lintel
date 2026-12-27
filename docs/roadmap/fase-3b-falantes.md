# Fase 3b: Falantes e impressão de voz

Estado: em andamento
Depende de: 3a
ADRs: 0010, 0015, 0018, 0019
Guia: `docs/guias/diarizacao.md` (leia antes de começar)

## Objetivo
Saber quem falou cada palavra, com nome, nos três modos de reunião, e não pedir ao usuário para nomear as mesmas pessoas toda semana.

## Entra
Tasks. Marque `[x]` ao terminar cada uma.
- [x] Indexar as correções por tempo na retranscrição (ADR-0034). Para 9.600 falas e 1.920 correções, a mediana passou de 547 para 60 ms.
- [x] Evitar comparar falas de tempos incompatíveis ao transcrever de novo (ADR-0034). Com quatro horas e 1% de correções, a mediana para nomes e correções passou de 296 para 19,25 ms.
- [x] Diarização com `sherpa-onnx-node` na trilha que tem várias vozes (o sistema no modo online, o microfone no presencial, as duas no híbrido), num `utilityProcess` que reinicia sozinho se cair. Roda depois do cancelamento de eco e do VAD da 3a. (`SherpaDiarizer` + `diarize-worker.js`, prioridade abaixo do normal, até 3 tentativas. Só as falas do VAD vão coladas para o pyannote, e no microfone entra o `mic-sem-eco.wav`. Rodado de verdade no Electron em 2026-12-18 sobre um áudio de 3 vozes: 3 falantes, os 6 trechos do gabarito com o falante certo, 16,5 s. Matando o processo no meio: "o processo caiu (tentativa 1 de 3). Começando de novo." e terminou com os 3 falantes)
- [ ] Número de falantes passado ao clustering quando conhecido (rodada de apresentação ou `meta.yaml`); senão, o limiar de distância. (feito pelo `meta.yaml` → `speakers: { sistema: 3 }`, com teste em `meetings.test.ts`; sem ele, limiar 0,9, medido no AMI em 2026-12-21 e mantido com o TitaNet (ADR-0028: DER de 20,6% no AMI; no Certas Palavras, trechos curtos de rádio, o 0,7 foi melhor, o que fica para o eval em pt-BR conferir). Falta a contagem pela rodada de apresentação: um número menor que o real força o clustering a juntar pessoas, então ela espera o eval mostrar quantas apresentações o `introNames` pega)
- [x] Alinhamento por palavra: cada palavra recebe o falante de maior sobreposição. Fala sobreposta fica marcada. (`assignSpeakers` em `domain/speakers.ts`: palavra num silêncio vai para o turno mais perto, e `overlap` marca a palavra com dois falantes; testes em `speakers.test.ts`)
- [ ] Impressão de voz: ao nomear um falante, o centroide é salvo em `%APPDATA%/Lintel/vozes.sqlite`, **um por pessoa e por canal** (ADR-0019). Na reunião seguinte, o nome vem sugerido por similaridade cosseno, e na faixa de dúvida o app pergunta. Confirmações abaixo do limiar alto não atualizam o centroide. (`SqliteVoiceStore`, limiares 0,8 e 0,55 com o TitaNet (ADR-0028), até a calibração com colegas. Cada voz guarda o modelo de embedding, e uma voz de outro modelo não é sugerida: as Configurações avisam e dar o nome de novo troca a voz. Testes: a segunda reunião vem com o nome certo, a faixa de dúvida pergunta e confirmar nela não muda a voz, uma voz por nome e canal. O vetor nunca vai para o checkpoint, o JSON da transcrição ou log)
- [x] Gerenciar vozes: listar e apagar uma a uma. (Configurações → Falantes → Vozes salvas: nome, canal, reuniões e data. O smoke `gravar` confere a voz listada e apagada)
- [x] Tela para dar nome aos falantes ("Falante 2 = Ana"), com sugestões vindas da rodada de apresentação e das vozes salvas. (painel "Quem falou?" na transcrição: abre sozinho enquanto falta nome e de novo pelo nome no turno. O nome certo pela voz vem preenchido; na dúvida ou pela apresentação, vira um botão "Ana?". O smoke `gravar` dá nome e confere a tela, o `transcricao.md` e o commit)
- [x] Redução de ruído (GTCRN do sherpa-onnx) atrás de uma opção, desligada até o eval mostrar ganho. (Configurações → Falantes → Reduzir ruído. O `gtcrn_simple.onnx` só é baixado com ela ligada, conferido pelo sha256, e limpa o áudio colado antes do pyannote. Rodado de verdade: no áudio de 3 vozes, o mesmo resultado, com 6,6 s a mais. O ganho fica para o eval)
- [x] A diarização é um job da ADR-0021: retoma depois de fechar o app. (estágio `falantes` do checkpoint, uma trilha por vez. Teste no híbrido: a queda na trilha do sistema retoma sem rodar de novo o Whisper nem a trilha do microfone)
- [ ] Conjunto de calibração das vozes: 10 a 20 vozes de colegas, gravadas pelo Teams e pelo microfone de mesa, para fixar os limiares (separado das 3 reuniões do eval). (a ferramenta está pronta: `npm run calibrar:vozes` lê `evals/vozes/<pessoa>/<canal>/*.wav`, tira o centroide com a mesma diarização do app, propõe os limiares e conta os nomes errados acima do alto; como gravar em `evals/vozes/README.md`. Rodada em 2026-12-18 com 12 trechos de 3 vozes sintéticas das reuniões do bench: mesma pessoa 0,98–0,99, pessoas diferentes 0,11–0,17, nenhum nome errado. Rodada em 2026-12-21 com 13 vozes reais do AMI (CC BY 4.0, microfone de cabeça, inglês; 4 delas em duas reuniões): mesma pessoa 0,68–0,95, diferentes até 0,51; com 0,75 e 0,55, nenhum nome errado, 92% preenchido e 8% pergunta. A proposta do script (0,60 e 0,60) fica de fora: sai de 13 pessoas e deixa só 0,09 de folga. Refeita no mesmo dia com o TitaNet (ADR-0028): mesma pessoa 0,79–0,95, diferentes até 0,51; com 0,8 e 0,55, nenhum nome errado, 92% preenchido e 8% pergunta. No Certas Palavras (pt-BR, CC BY-NC 4.0, 4 pessoas em 46 trechos de rádio, 293 pares da mesma pessoa e 3.456 de pessoas diferentes): com 0,8 e 0,55, 9,9% preenchido, 74,1% pergunta e 2 nomes errados, entre os dois apresentadores. Falta gravar os colegas e o canal do Teams)

## Fica fora
- Alinhamento forçado com wav2vec2 (backlog, ADR-0015).
- Nomes pelo indicador de quem fala no Teams (backlog, ADR-0019).

## Entregáveis
- O port `Diarizer` e o port `VoiceStore`, com adapters reais e falsos.
- `evals/vozes/` com os pares de calibração e um relatório dos limiares escolhidos.

## Pronto quando
- [ ] Uma reunião presencial de 10 min com 3 pessoas gera pelo menos 3 falantes distintos. (o `bench:audio -- presencial-3p` mediu em 2026-12-25, já com a segunda passada da ADR-0029: 4 vozes sintéticas numa sala simulada, 6,6 min, 4 falantes, DER 3,4%, acerto 96%. A cena serviu para escolher os limiares, então não é prova independente; ver `evals/reports/2026-12-25-audio.md`. Falta a reunião de verdade)
- [ ] Numa segunda reunião com as mesmas pessoas, os nomes vêm sugeridos sem o usuário digitar, e o acerto de falante fica dentro da meta do eval. (o `bench:audio -- segunda-reuniao` mediu em 2026-12-25 com fala humana lida do MLS pt, 4 grupos, já com a segunda passada da ADR-0029: das 12 pessoas, 11 voltaram preenchidas com o nome certo e 1 virou pergunta com o nome certo, nenhum errado; a pessoa nova ficou sem nome nos 4; acerto de falante de 97,6 a 100%. A mesma ressalva dos limiares vale aqui; ver `evals/reports/2026-12-25-audio.md`. Falta gente conversando numa reunião de verdade)
- [ ] No conjunto de calibração, nenhum nome errado fica acima do limiar alto. (o `bench:audio -- vozes` mediu em 2026-12-21 e 2026-12-25, com o mesmo resultado e 54 pessoas do MLS pt, 158 trechos, microfone e Opus: nenhum nome errado com 0,8 e 0,55; a mesma pessoa vem preenchida em 59% e vira pergunta em 41%. Não é o conjunto de colegas)
- [x] Matar o processo da diarização no meio não derruba a gravação nem a UI, e o job retoma. (`npm run smoke -- diarizacao-queda` com LINTEL_SMOKE_MODELS e LINTEL_SMOKE_WAV, em 2026-12-21: com uma gravação rodando pela tela, a separação de verdade do áudio de 3 vozes sintéticas teve o processo morto de fora depois de 3 s. Saiu "o processo caiu (tentativa 1 de 3). Começando de novo.", um processo novo terminou em 21,8 s no total, a tela respondeu em 1 ms, o mic.wav foi de 192 kB a 768 kB e o timer de 00:06 a 00:24, e a gravação parou normal: ok true)

## Notas para o agente
- Trocar a diarização por outra técnica deve ser só um adapter novo de `Diarizer`. Se precisar mexer em caso de uso, o port está errado.
- Embedding de voz é dado biométrico: nunca grave em pasta de projeto nem em log.
