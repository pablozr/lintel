// Relógio único da gravação (ADR-0019): microfone (entrada 0) e sistema (entrada 1) passam por
// este mesmo processor, no mesmo AudioContext de 16 kHz, e são gravados a partir do mesmo
// contador de amostras. Só o microfone recebe tratamento na hora: ganho fixo e limitador suave
// (ADR-0015). Fica fora do bundle do Angular porque o AudioWorklet carrega um arquivo próprio.

/** Acima deste nível o limitador começa a curvar o sinal em vez de deixar ele cortar. */
const KNEE = 0.7;

function limit(x) {
  const a = Math.abs(x);
  if (a <= KNEE) return x;
  return Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)));
}

function toInt16(x) {
  const c = Math.max(-1, Math.min(1, x));
  return c < 0 ? c * 0x8000 : c * 0x7fff;
}

/** Média dos canais da amostra i (o loopback chega em estéreo). */
function mono(channels, i) {
  if (!channels || channels.length === 0) return 0;
  let sum = 0;
  for (const ch of channels) sum += ch[i];
  return sum / channels.length;
}

class CaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { chunkSamples, micGain } = options.processorOptions;
    this.chunkSamples = chunkSamples;
    this.micGain = micGain;
    this.levelEvery = Math.round(sampleRate / 10);
    this.recording = false;
    this.reset();
    this.peakMic = 0;
    this.peakSys = 0;
    this.sinceLevel = 0;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'gravar') {
        this.reset();
        this.recording = true;
      } else if (data.type === 'parar') {
        this.flush();
        this.recording = false;
        this.port.postMessage({ type: 'parou', samples: this.samples });
      }
    };
  }

  reset() {
    this.mic = new Int16Array(this.chunkSamples);
    this.sys = new Int16Array(this.chunkSamples);
    this.fill = 0;
    /** Amostras gravadas desde "gravar": o contador comum das duas trilhas. */
    this.samples = 0;
  }

  flush() {
    if (this.fill === 0) return;
    const mic = this.mic.slice(0, this.fill);
    const sys = this.sys.slice(0, this.fill);
    this.port.postMessage({ type: 'pedaco', sampleIndex: this.samples - this.fill, mic: mic.buffer, sys: sys.buffer }, [
      mic.buffer,
      sys.buffer,
    ]);
    this.mic = new Int16Array(this.chunkSamples);
    this.sys = new Int16Array(this.chunkSamples);
    this.fill = 0;
  }

  process(inputs) {
    const micIn = inputs[0];
    const sysIn = inputs[1];
    const frames = micIn?.[0]?.length ?? sysIn?.[0]?.length ?? 128;
    for (let i = 0; i < frames; i++) {
      const m = limit(mono(micIn, i) * this.micGain);
      const s = Math.max(-1, Math.min(1, mono(sysIn, i)));
      this.peakMic = Math.max(this.peakMic, Math.abs(m));
      this.peakSys = Math.max(this.peakSys, Math.abs(s));
      if (this.recording) {
        this.mic[this.fill] = toInt16(m);
        this.sys[this.fill] = toInt16(s);
        this.fill++;
        this.samples++;
        if (this.fill === this.chunkSamples) this.flush();
      }
    }
    this.sinceLevel += frames;
    if (this.sinceLevel >= this.levelEvery) {
      this.port.postMessage({ type: 'nivel', mic: this.peakMic, sys: this.peakSys, samples: this.samples });
      this.peakMic = 0;
      this.peakSys = 0;
      this.sinceLevel = 0;
    }
    return true;
  }
}

registerProcessor('lintel-captura', CaptureProcessor);
