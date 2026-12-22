// Processamento de sinal do bench de áudio, sobre amostras em ponto flutuante a 16 kHz. Tudo
// determinístico: o que é aleatório sai de uma semente.

export const TAXA = 16_000;

/** Gerador mulberry32: a mesma semente dá a mesma cena. */
export function aleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const amplitude = (db: number) => 10 ** (db / 20);

/** O nível RMS em dBFS da parte ativa: os quadros de 20 ms acima de -50 dBFS. */
export function nivelAtivo(x: Float32Array): number {
  const quadro = TAXA / 50;
  let soma = 0;
  let n = 0;
  for (let i = 0; i + quadro <= x.length; i += quadro) {
    let e = 0;
    for (let j = i; j < i + quadro; j++) e += x[j]! ** 2;
    if (e / quadro > 1e-5) {
      soma += e;
      n += quadro;
    }
  }
  return n ? 10 * Math.log10(soma / n) : -100;
}

export function comNivel(x: Float32Array, db: number): Float32Array {
  const ganho = amplitude(db - nivelAtivo(x));
  return x.map((v) => v * ganho);
}

/** Tira o silêncio das pontas, para o tempo da verdade ser o da fala. */
export function aparar(x: Float32Array, limiar = 0.005): Float32Array {
  let de = 0;
  let ate = x.length;
  while (de < ate && Math.abs(x[de]!) < limiar) de++;
  while (ate > de && Math.abs(x[ate - 1]!) < limiar) ate--;
  return x.slice(de, ate);
}

/** Soma `x` em `alvo` a partir da amostra `em`; o que passa do fim cai fora. */
export function somar(alvo: Float32Array, x: Float32Array, em: number, ganho = 1): void {
  for (let i = 0; i < x.length && em + i < alvo.length; i++) if (em + i >= 0) alvo[em + i] = alvo[em + i]! + x[i]! * ganho;
}

/** Ruído rosado aproximado (branco com um passa-baixas de um polo), no nível RMS pedido. */
export function ruido(n: number, db: number, semente: number): Float32Array {
  const r = aleatorio(semente);
  const x = new Float32Array(n);
  let baixo = 0;
  let energia = 0;
  for (let i = 0; i < n; i++) {
    const branco = r() * 2 - 1;
    baixo = 0.95 * baixo + 0.05 * branco;
    x[i] = baixo * 4 + branco * 0.15;
    energia += x[i]! ** 2;
  }
  const ganho = amplitude(db) / Math.sqrt(energia / n || 1);
  return x.map((v) => v * ganho);
}

export interface Sala {
  /** Tempo para o som cair 60 dB, em segundos. */
  rt60: number;
  /** Energia das reflexões em relação ao som direto, em dB. */
  reflexoesDb: number;
  reflexoes: number;
  semente: number;
}

/**
 * Resposta de uma sala pequena como som direto mais reflexões esparsas que decaem. Devolve
 * [amostra, ganho]: convoluir com poucas dezenas de ecos custa pouco.
 */
export function respostaDaSala(sala: Sala): [number, number][] {
  const r = aleatorio(sala.semente);
  const cauda: [number, number][] = [];
  let energia = 0;
  for (let i = 0; i < sala.reflexoes; i++) {
    const t = 0.002 + r() * sala.rt60 * 0.8;
    const ganho = 10 ** ((-3 * t) / sala.rt60) * (r() < 0.5 ? -1 : 1) * (0.5 + r() / 2);
    cauda.push([Math.round(t * TAXA), ganho]);
    energia += ganho ** 2;
  }
  const escala = amplitude(sala.reflexoesDb) / Math.sqrt(energia || 1);
  return [[0, 1], ...cauda.map(([i, g]): [number, number] => [i, g * escala])];
}

export function convoluir(x: Float32Array, resposta: readonly [number, number][]): Float32Array {
  const out = new Float32Array(x.length + Math.max(...resposta.map(([i]) => i)));
  for (const [atraso, ganho] of resposta) for (let i = 0; i < x.length; i++) out[i + atraso] = out[i + atraso]! + x[i]! * ganho;
  return out;
}

/** Alto-falante pequeno: achata os picos. Quase linear no volume baixo. */
export function naoLinear(x: Float32Array, forca = 1.5): Float32Array {
  return x.map((v) => Math.tanh(forca * v) / forca);
}

/** Varredura de 500 Hz a 3 kHz com as pontas suavizadas: o pico da correlação é estreito. */
export function chirp(segundos = 1, pico = 0.25, taxa = TAXA): Float32Array {
  const n = Math.round(segundos * taxa);
  const borda = Math.round(0.05 * taxa);
  return Float32Array.from({ length: n }, (_, i) => {
    const t = i / taxa;
    const janela = Math.min(1, i / borda, (n - 1 - i) / borda);
    return pico * janela * Math.sin(2 * Math.PI * (500 * t + (1250 * t * t) / segundos));
  });
}

function fft(re: Float64Array, im: Float64Array, inversa: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inversa ? 2 : -2) * Math.PI) / len;
    for (let i = 0; i < n; i += len)
      for (let j = 0; j < len / 2; j++) {
        const wr = Math.cos(ang * j);
        const wi = Math.sin(ang * j);
        const a = i + j;
        const b = a + len / 2;
        const tr = re[b]! * wr - im[b]! * wi;
        const ti = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
      }
  }
}

export interface Achado {
  /** A amostra em que o modelo começa dentro do sinal. */
  em: number;
  /** Correlação normalizada no pico, de 0 a 1. */
  correlacao: number;
  /** O pico sobre o RMS da correlação na janela: quanto ele se destaca. */
  destaque: number;
}

/** Onde o modelo aparece no sinal, por correlação cruzada normalizada pela energia local. */
export function achar(sinal: Float32Array, modelo: Float32Array): Achado {
  const lags = sinal.length - modelo.length + 1;
  if (lags <= 0) return { em: 0, correlacao: 0, destaque: 0 };
  let n = 1;
  while (n < sinal.length + modelo.length) n <<= 1;
  const [ar, ai, br, bi] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  ar.set(sinal);
  br.set(modelo);
  fft(ar, ai, false);
  fft(br, bi, false);
  for (let i = 0; i < n; i++) {
    const re = ar[i]! * br[i]! + ai[i]! * bi[i]!;
    const im = ai[i]! * br[i]! - ar[i]! * bi[i]!;
    ar[i] = re;
    ai[i] = im;
  }
  fft(ar, ai, true);
  const energiaModelo = modelo.reduce((s, v) => s + v * v, 0);
  const acumulada = new Float64Array(sinal.length + 1);
  for (let i = 0; i < sinal.length; i++) acumulada[i + 1] = acumulada[i]! + sinal[i]! ** 2;
  // Piso de energia: num trecho quase mudo a normalização inflaria o nada.
  const piso = energiaModelo * 1e-6;
  let melhor = 0;
  let em = 0;
  let soma = 0;
  for (let lag = 0; lag < lags; lag++) {
    const local = acumulada[lag + modelo.length]! - acumulada[lag]!;
    const c = Math.abs(ar[lag]! / n) / Math.sqrt(energiaModelo * Math.max(local, piso));
    soma += c * c;
    if (c > melhor) {
      melhor = c;
      em = lag;
    }
  }
  const rms = Math.sqrt(soma / lags);
  return { em, correlacao: melhor, destaque: rms ? melhor / rms : 0 };
}

/** Lê um WAV PCM de 16 bits (o primeiro canal, se houver dois). */
export function lerWav(buf: Buffer): Float32Array {
  let canais = 1;
  for (let at = 12; at + 8 <= buf.length; ) {
    const id = buf.toString('ascii', at, at + 4);
    const tamanho = buf.readUInt32LE(at + 4);
    if (id === 'fmt ') canais = buf.readUInt16LE(at + 10);
    if (id === 'data') {
      const amostras = Math.floor(Math.min(tamanho, buf.length - at - 8) / (2 * canais));
      return Float32Array.from({ length: amostras }, (_, i) => buf.readInt16LE(at + 8 + i * 2 * canais) / 32768);
    }
    at += 8 + tamanho + (tamanho % 2);
  }
  throw new Error('WAV sem bloco de dados');
}

/** WAV mono de 16 bits com o cabeçalho de 44 bytes que o app grava. */
export function wav(x: Float32Array, taxa = TAXA): Buffer {
  const out = Buffer.alloc(44 + x.length * 2);
  out.write('RIFF', 0, 'ascii');
  out.writeUInt32LE(36 + x.length * 2, 4);
  out.write('WAVEfmt ', 8, 'ascii');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(taxa, 24);
  out.writeUInt32LE(taxa * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'ascii');
  out.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i]!)) * 32767), 44 + i * 2);
  return out;
}
