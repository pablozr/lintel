# 0015. Pipeline de áudio com VAD, alinhamento por palavra e impressão de voz

Estado: aceita
Data: 2026-12-15

Complementa a ADR-0010 (trilhas separadas e sherpa-onnx), sem substituí-la. Explicação conceito por conceito em `docs/guias/diarizacao.md`.

## Contexto
A ADR-0010 decidiu de onde vem cada voz (trilhas) e qual ferramenta separa as vozes (sherpa-onnx). Faltava decidir quatro coisas:
- o que acontece com o silêncio, que faz o Whisper inventar texto;
- como juntar o texto do Whisper com os falantes da diarização;
- o que fazer quando duas pessoas falam ao mesmo tempo;
- como não pedir ao usuário, toda reunião, para dar nome às mesmas pessoas.

Os apps abertos mais próximos já resolveram isso e servem de referência (ver `docs/pesquisa/mercado.md`):
- OpenWhispr, com a mesma stack (Electron, whisper.cpp, sherpa-onnx-node);
- Handy, com o Silero VAD;
- WhisperX, que atribui falante a cada palavra.

## Decisão
- **VAD antes de tudo.** O Silero VAD (modelo ONNX, ~2 MB) marca os trechos com fala em cada trilha. O Whisper e a diarização só recebem esses trechos. Usar o VAD embutido do whisper.cpp ou o do sherpa-onnx, o que estiver na versão fixada.
- **Redução de ruído opcional.** Um modelo de realce de fala do sherpa-onnx (ex.: GTCRN) pode rodar antes do Whisper. Fica desligado por padrão e só passa a ligado se o eval mostrar WER menor: limpeza agressiva às vezes piora o Whisper.
- **Gravação protegida.** Ganho fixo com limitador suave no microfone (anticlipping, como o Meetily). As trilhas ficam separadas no disco; mistura e ducking só na reprodução.
- **Diarização por trilha**, como na ADR-0010, com sherpa-onnx:
  1. segmentação pyannote-3.0 em ONNX;
  2. embeddings de falante (3D-Speaker ou NeMo TitaNet; o eval escolhe);
  3. clustering. Quando o número de pessoas é conhecido (rodada de apresentação ou `meta.yaml` da reunião), ele é passado ao clustering; senão, vale o limiar de distância.
- **Alinhamento por palavra.** O Whisper roda com tempos por palavra (saída JSON completa do whisper.cpp). Cada palavra recebe o falante cujo segmento mais se sobrepõe a ela, a mesma regra do `assign_word_speakers` do WhisperX. Depois, palavras seguidas do mesmo falante viram uma fala. Trechos com dois falantes ativos ficam marcados como `sobreposicao: true`.
- **Impressão de voz entre reuniões.** Quando o usuário dá nome a um cluster, a média dos embeddings dele (o centroide) é salva para aquela pessoa. Na próxima reunião, cada cluster novo é comparado com as vozes salvas por similaridade cosseno:
  - acima do limiar alto, o nome é sugerido já preenchido;
  - na faixa de dúvida, o app pergunta;
  - abaixo, a pessoa é nova.
  
  Os limiares saem do eval. As vozes ficam em `%APPDATA%/Lintel/vozes.sqlite`, fora das pastas de projeto, e podem ser apagadas uma a uma.
- **Isolamento.** VAD, realce, diarização e alinhamento rodam num `utilityProcess` do Electron, não no main. Se o addon nativo cair, a gravação e a UI continuam vivas.

## Alternativas consideradas
- WhisperX ou pyannote completos: melhor alinhamento, mas exigem Python e aceite dos termos do pyannote no Hugging Face (ADR-0002).
- Alinhamento forçado com wav2vec2 (CTC): tempos de palavra mais exatos, mas um modelo a mais por idioma. Fica para depois, se o acerto de falante ficar abaixo da meta.
- Sem impressão de voz: mais simples, mas o usuário nomeia as mesmas pessoas toda semana. É o atrito que o OpenWhispr resolveu.
- Redução de ruído sempre ligada: risco de piorar o WER sem ninguém perceber.

## Consequências
- O Whisper para de "ouvir" frases no silêncio, e a passada final fica mais rápida, porque o silêncio não é transcrito.
- O eval de transcrição ganha duas métricas: DER (erro de diarização) e acerto de reconhecimento de voz na segunda reunião com as mesmas pessoas.
- Embedding de voz é dado biométrico. Mesmo com LGPD fora do escopo, fica só local, fora do git do projeto e com botão de apagar.
- Mais um processo para empacotar e monitorar. O `utilityProcess` precisa reiniciar sozinho se cair.
