// Cenário 6: deriva entre as duas trilhas na captura de verdade do app. O PC toca chirps curtos no
// começo e no fim; eles entram pelo loopback e pelo microfone, e a diferença entre as duas trilhas
// não pode mudar de um momento para o outro. A gravação tem som do ambiente: é apagada no fim e não
// é transcrita nem guardada.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { Ambiente } from './pipeline';
import { achar, chirp, lerWav, TAXA, wav } from './sinal';

const CHIRPS = 3;
const ENTRE_CHIRPS_S = 4;
/** Pico sobre o RMS da correlação. Num trecho sem o chirp o maior pico fica perto de 5. */
const DESTAQUE_MINIMO = 10;

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Ponta {
  /** Quando o chirp aparece na trilha do sistema, em segundos de gravação. */
  em: number;
  /** O microfone em relação ao sistema, em ms. */
  diferencaMs: number;
  destaqueSistema: number;
  destaqueMic: number;
}

/** Os chirps achados num trecho das duas trilhas. */
export function medirPonta(mic: Float32Array, sistema: Float32Array, modelo: Float32Array, de: number, ate: number): Ponta[] {
  const trecho = sistema.slice(de, ate);
  const pontas: Ponta[] = [];
  for (let i = 0; i < CHIRPS; i++) {
    const s = achar(trecho, modelo);
    const em = de + s.em;
    // Apaga o que já foi achado, para a próxima volta achar outro.
    trecho.fill(0, Math.max(0, s.em - modelo.length), s.em + modelo.length);
    if (s.destaque < DESTAQUE_MINIMO) continue;
    const inicio = Math.max(0, em - TAXA / 2);
    const m = achar(mic.subarray(inicio, em + modelo.length + TAXA), modelo);
    pontas.push({ em: em / TAXA, diferencaMs: ((inicio + m.em - em) / TAXA) * 1000, destaqueSistema: s.destaque, destaqueMic: m.destaque });
  }
  return pontas.sort((a, b) => a.em - b.em);
}

export const ouvidas = (pontas: readonly Ponta[]) => pontas.filter((p) => p.destaqueMic >= DESTAQUE_MINIMO);

export function mediana(x: readonly number[]): number {
  const ordem = [...x].sort((a, b) => a - b);
  const meio = Math.floor(ordem.length / 2);
  return ordem.length % 2 ? ordem[meio]! : (ordem[meio - 1]! + ordem[meio]!) / 2;
}

/** Abaixo disto do pedido a gravação perdeu áudio, e a deriva não vale. */
const DURACAO_MINIMA = 0.98;

/**
 * O contador de amostras contra o relógio, pelo `captura.json` (só índice e hora de cada pedaço).
 * Um buraco é um pedaço que chegou mais de meio segundo depois do que o áudio dele explica.
 */
export function relogio(pedacos: readonly { sample: number; perfNow: number }[]) {
  const buracos: { noSegundo: number; faltamS: number }[] = [];
  for (let i = 1; i < pedacos.length; i++) {
    const a = pedacos[i - 1]!;
    const b = pedacos[i]!;
    const faltamS = (b.perfNow - a.perfNow) / 1000 - (b.sample - a.sample) / TAXA;
    if (faltamS > 0.5) buracos.push({ noSegundo: Math.round(a.sample / TAXA), faltamS: Math.round(faltamS * 10) / 10 });
  }
  const primeiro = pedacos[0];
  const ultimo = pedacos.at(-1);
  const relogioS = primeiro && ultimo ? (ultimo.perfNow - primeiro.perfNow) / 1000 : 0;
  const amostrasS = primeiro && ultimo ? (ultimo.sample - primeiro.sample) / TAXA : 0;
  return { relogioS, amostrasS, buracos };
}

function achado(dir: string, nome: string): string | null {
  if (!existsSync(dir)) return null;
  for (const e of readdirSync(dir, { withFileTypes: true, recursive: true })) if (e.name === nome) return join(e.parentPath, e.name);
  return null;
}

function tocar(arquivo: string): void {
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(New-Object System.Media.SoundPlayer $env:LINTEL_CHIRP).PlaySync()'], {
    env: { ...process.env, LINTEL_CHIRP: arquivo },
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(`Não deu para tocar o chirp: ${r.stderr}`);
}

async function gravar(amb: Ambiente, segundos: number) {
  const base = mkdtempSync(join(amb.cache, 'deriva-'));
  try {
    const userData = join(base, 'dados');
    const projetos = join(base, 'projetos');
    mkdirSync(userData, { recursive: true });
    writeFileSync(join(userData, 'settings.json'), JSON.stringify({ defaultRoot: projetos, knownRoots: [] }));
    const modelo = chirp();
    const arquivoChirp = join(base, 'chirp.wav');
    writeFileSync(arquivoChirp, wav(modelo));

    let tocadosEmS: number[] = [];
    const env: NodeJS.ProcessEnv = { ...process.env, LINTEL_SMOKE: '1', LINTEL_SMOKE_STEP: 'deriva', LINTEL_SMOKE_SECONDS: String(segundos), LINTEL_USER_DATA: userData };
    delete env['ELECTRON_RUN_AS_NODE'];
    const electron = createRequire(__filename)('electron') as string;
    const app = spawn(electron, ['.'], { cwd: amb.raiz, env });
    let saida = '';
    app.stdout.on('data', (c) => (saida += c));
    app.stderr.on('data', (c) => process.stderr.write(c));
    const fim = new Promise<number>((r) => app.on('exit', (code) => r(code ?? 1)));
    let saiu = false;
    void fim.then(() => (saiu = true));
    // Só contra travamento: com a CPU a 100%, abrir e finalizar já somaram mais de 4 min.
    const limite = setTimeout(() => app.kill(), (segundos + 900) * 1000);
    try {
      let inicio = 0;
      for (let i = 0; i < 1800 && !inicio && !saiu; i++) {
        const sistema = achado(projetos, 'sistema.wav');
        if (sistema && statSync(sistema).size > 44) inicio = Date.now();
        else await espera(100);
      }
      if (!inicio) throw new Error(`A gravação não começou.\n${saida}`);
      const tocados: number[] = [];
      const tocarEm = async (s: number) => {
        await espera(Math.max(0, inicio + s * 1000 - Date.now()));
        if (saiu) throw new Error(`O app saiu antes da hora.\n${saida}`);
        tocados.push(Math.round((Date.now() - inicio) / 100) / 10);
        tocar(arquivoChirp);
      };
      for (let i = 0; i < CHIRPS; i++) await tocarEm(5 + i * ENTRE_CHIRPS_S);
      for (let i = 0; i < CHIRPS; i++) await tocarEm(segundos - 20 + i * ENTRE_CHIRPS_S);
      const codigo = await fim;
      if (codigo !== 0) throw new Error(`O app terminou com código ${codigo}.\n${saida}`);
      tocadosEmS = tocados;
    } finally {
      clearTimeout(limite);
      if (!saiu) {
        app.kill();
        await fim;
      }
    }

    const ler = (nome: string) => lerWav(readFileSync(achado(projetos, nome)!));
    const mic = ler('mic.wav');
    const sistema = ler('sistema.wav');
    // Com a janela oculta os timers do renderer atrasam, e a gravação pode passar do pedido.
    const janela = 120 * TAXA;
    const meio = Math.floor(sistema.length / 2);
    const captura = JSON.parse(readFileSync(achado(projetos, 'captura.json')!, 'utf8')) as { pedacos: { sample: number; perfNow: number }[] };
    return {
      /** Quando cada chirp foi pedido, em segundos de relógio desde o começo. */
      tocadosEmS,
      relogio: relogio(captura.pedacos),
      segundosGravados: { mic: mic.length / TAXA, sistema: sistema.length / TAXA },
      comeco: medirPonta(mic, sistema, modelo, 0, Math.min(janela, meio)),
      fim: medirPonta(mic, sistema, modelo, Math.max(meio, sistema.length - janela), sistema.length),
    };
  } finally {
    // O Electron pode demorar um instante para soltar os arquivos.
    rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
  }
}

export async function deriva(amb: Ambiente, minutos: number) {
  const build = spawnSync('npm run build', { cwd: amb.raiz, shell: true, stdio: 'inherit' });
  if (build.status !== 0) throw new Error('O build falhou.');
  const rodar = async (min: number) => {
    console.log(`\n== Deriva: gravando ${min} min`);
    const r = await gravar(amb, min * 60);
    const comeco = ouvidas(r.comeco);
    const fim = ouvidas(r.fim);
    const perdeu = r.segundosGravados.sistema < min * 60 * DURACAO_MINIMA;
    const derivaMs = !perdeu && comeco.length && fim.length ? mediana(fim.map((p) => p.diferencaMs)) - mediana(comeco.map((p) => p.diferencaMs)) : null;
    return { minutos: min, perdeuAudio: perdeu, ...r, derivaMs };
  };
  const sonda = await rodar(Math.min(2, minutos));
  if (sonda.perdeuAudio) return { naoMedido: 'a gravação perdeu áudio na sonda', sonda };
  if (sonda.derivaMs === null) {
    const motivo = sonda.comeco.length + sonda.fim.length === 0 ? 'os chirps não apareceram na trilha do sistema' : 'o microfone não ouviu o alto-falante nas duas pontas';
    return { naoMedido: motivo, sonda };
  }
  return minutos > 2 ? { sonda, completa: await rodar(minutos) } : { sonda };
}
