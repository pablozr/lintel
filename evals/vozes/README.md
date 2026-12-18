# Calibração das vozes

Fixa os limiares da impressão de voz (`VOICE_THRESHOLDS` em `src/main/modules/meetings/domain/speakers.ts`, ADR-0015 e ADR-0019). Fica separado das reuniões do eval (`docs/evals/README.md`): os limiares precisam de muitos pares "mesma pessoa" e "pessoas diferentes", e três reuniões não dão isso.

## Gravar

10 a 20 colegas. Cada um grava **dois trechos de ~30 s por canal**, em dias ou horários diferentes se der, falando normalmente (não lendo a mesma frase):

```
evals/vozes/
  p01/
    microfone/1.wav   microfone de mesa, na sala
    microfone/2.wav
    sistema/1.wav     a voz da pessoa como chega pelo Teams
    sistema/2.wav
  p02/
  ...
```

- Use códigos (`p01`, `p02`) no lugar de nomes: o relatório cita as pastas e vai para o git.
- O áudio **não vai para o git** (`*.wav` no `.gitignore`, ADR-0018). Guarde os originais fora do repositório.
- Formato: WAV PCM de 16 bits a 16 kHz, mono ou estéreo. Para converter: `ffmpeg -i entrada -ac 1 -ar 16000 -c:a pcm_s16le saida.wav`.
- Só uma pessoa por trecho. Para o `sistema`, grave uma chamada do Teams com o Lintel e recorte as falas dela no `sistema.wav`.

## Rodar

```
npm run calibrar:vozes
npm run calibrar:vozes -- <outra-pasta> --modelos <pasta-dos-modelos> --relatorio <arquivo.md>
```

O script tira o centroide de cada trecho com a mesma diarização do app (dentro do Electron), compara os trechos do mesmo canal dois a dois e grava `relatorio.md` aqui. Os centroides ficam só na memória. Ele mostra:
- as notas da mesma pessoa e de pessoas diferentes, por canal;
- como os limiares de hoje e os propostos se saem: quanto vem preenchido, quanto pergunta, quanto vira pessoa nova e quantos **nomes errados seriam preenchidos** (tem que ser 0, critério da fase 3b);
- os pares mais perigosos, para ouvir.

A proposta põe o limiar alto 0,05 acima do par de pessoas diferentes mais parecido, e a dúvida onde 95% dos pares da mesma pessoa ainda caem pelo menos na pergunta. Ajuste `VOICE_THRESHOLDS` à mão e registre o motivo no relatório.
