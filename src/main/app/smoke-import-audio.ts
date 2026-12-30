import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { SAMPLE_RATE } from '../../shared/contracts';
import { DialogRecordingFile } from '../modules/meetings';
import { createDecoderWindow, DECODER_URL } from './audio-decoder-window';
import { smokeUi } from './smoke-ui';

type Js = <T>(code: string) => Promise<T>;

/** O "seletor" devolve o arquivo que o passo gerou; a leitura e a decodificação são as do app. */
const chosen: { path: string | null } = { path: null };
export const smokeRecordingFile = new DialogRecordingFile(async () => chosen.path);

/** WAV estéreo de 44,1 kHz com um tom em cada canal. */
function wav(seconds: number): Buffer {
  const rate = 44_100;
  const frames = rate * seconds;
  const file = Buffer.alloc(44 + frames * 4);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + frames * 4, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(2, 22);
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 4, 28);
  file.writeUInt16LE(4, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    file.writeInt16LE(Math.round(12_000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 4);
    file.writeInt16LE(Math.round(8_000 * Math.sin((2 * Math.PI * 1_200 * i) / rate)), 46 + i * 4);
  }
  return file;
}

/** Grava `seconds` de bipe (e, no vídeo, um quadro) com o MediaRecorder do próprio Chromium. */
const record = (mimeType: string, seconds: number, audio: boolean, video: boolean) => `(async () => {
  if (!MediaRecorder.isTypeSupported(${JSON.stringify(mimeType)})) return null;
  const context = new AudioContext();
  await context.resume();
  const tracks = [];
  if (${audio}) {
    const tone = context.createOscillator();
    const out = context.createMediaStreamDestination();
    tone.connect(out);
    tone.start();
    tracks.push(...out.stream.getAudioTracks());
  }
  let paint;
  if (${video}) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 120 });
    const pen = canvas.getContext('2d');
    let frame = 0;
    paint = setInterval(() => { pen.fillStyle = frame++ % 2 ? '#111' : '#eee'; pen.fillRect(0, 0, 160, 120); }, 40);
    tracks.push(...canvas.captureStream(25).getVideoTracks());
  }
  const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: ${JSON.stringify(mimeType)} });
  const parts = [];
  recorder.ondataavailable = (event) => parts.push(event.data);
  const stopped = new Promise((done) => (recorder.onstop = done));
  recorder.start();
  await new Promise((done) => setTimeout(done, ${seconds * 1000}));
  recorder.stop();
  await stopped;
  clearInterval(paint);
  const buffer = await new Blob(parts).arrayBuffer();
  const bytes = Array.from(new Uint8Array(buffer));
  // A referência é outro decodificador sobre os mesmos bytes: a duração gravada varia com a carga da máquina.
  const decoded = ${audio} ? (await context.decodeAudioData(buffer)).duration : 0;
  await context.close();
  return { bytes, seconds: decoded };
})()`;
type Recording = { bytes: number[]; seconds: number } | null;

/** O que um preload hostil tentaria na janela que decodifica: os canais do app, a rede e o microfone. */
const hostilePreload = (tcp: number) => `
const { ipcRenderer } = require('electron');
const attempt = async (what) => {
  try { await what(); return 'passou'; } catch (error) { return String(error.message || error); }
};
void (async () => {
  const result = {
    canal: await attempt(() => ipcRenderer.invoke('projects:list')),
    fetch: await attempt(() => fetch('http://127.0.0.1:${tcp}/fetch', { mode: 'no-cors' })),
    app: await attempt(() => fetch('app://renderer/index.html', { mode: 'no-cors' })),
    socket: await attempt(() => new Promise((done, fail) => {
      const socket = new WebSocket('ws://127.0.0.1:${tcp}/socket');
      socket.onopen = done;
      socket.onerror = () => fail(new Error('recusado'));
    })),
    microfone: await attempt(async () => (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks()),
  };
  await ipcRenderer.invoke('smoke:sonda', result);
})();
`;

async function probeDecoderWindow(folder: string, report: Record<string, unknown>, checks: Record<string, boolean>): Promise<void> {
  // O servidor conta o que sair da janela, seja qual for o erro que ela veja. O WebRTC não entra aqui:
  // ele não alcança o 127.0.0.1, e a configuração que o barra é conferida no teste de unidade.
  let connections = 0;
  const tcp = createServer((socket) => {
    connections++;
    socket.on('error', () => undefined);
    socket.end('HTTP/1.1 200 OK\r\ncontent-length: 0\r\n\r\n');
  });
  await new Promise<void>((done) => tcp.listen(0, '127.0.0.1', done));
  const preload = join(folder, 'preload-hostil.js');
  writeFileSync(preload, hostilePreload((tcp.address() as { port: number }).port));
  const probe = await createDecoderWindow(preload);
  try {
    const answered = new Promise<Record<string, string>>((done, fail) => {
      probe.webContents.ipc.handle('smoke:sonda', (_event, result) => done(result as Record<string, string>));
      setTimeout(() => fail(new Error('a sonda não respondeu')), 30_000);
    });
    await probe.loadURL(DECODER_URL);
    const result = await answered;
    report['sonda'] = { ...result, conexoes: connections };
    checks['janelaSemCanalDoApp'] = result['canal']!.includes('Chamada recusada');
    checks['janelaSemRede'] =
      result['fetch'] !== 'passou' && result['app'] !== 'passou' && result['socket'] !== 'passou' && connections === 0;
    checks['janelaSemMicrofone'] = result['microfone'] !== 'passou';
  } finally {
    probe.destroy();
    tcp.close();
  }
}

/**
 * Importa pela tela um WAV gerado na hora, um m4a e um mp4 com vídeo gravados pelo Chromium, recusa o que
 * não serve e cancela um arquivo longo. A decodificação é a de verdade; o transcritor é o falso do smoke.
 */
export async function importAudioThroughUi(
  win: BrowserWindow,
  js: Js,
  waitFor: string,
  dir: string,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, has, text } = smokeUi(win, js, waitFor);
  const source = mkdtempSync(join(tmpdir(), 'lintel-smoke-audio-'));
  const until = async (code: string, tries = 300) =>
    js<boolean>(`(async () => {
      for (let i = 0; i < ${tries}; i++) {
        if (${code}) return true;
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    })()`);
  const meetings = () => (existsSync(join(dir, 'reunioes')) ? readdirSync(join(dir, 'reunioes'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : []);
  const choose = async (name: string, content: Buffer) => {
    chosen.path = join(source, name);
    writeFileSync(chosen.path, content);
    utimesSync(chosen.path, new Date(2026, 11, 23, 8, 15), new Date(2026, 11, 23, 8, 15));
    await click('[data-testid="import-menu"]');
    await click('[data-testid="import-recording"]');
  };
  const confirm = async (date: string) => {
    await js(`(${waitFor})('[data-testid="import-date"]').then((el) => {
      el.value = ${JSON.stringify(date)};
      el.dispatchEvent(new Event('input'));
    })`);
    await click('[data-testid="import-confirm"]');
  };
  const closed = () => until(`!document.querySelector('[data-testid="import-dialog"]')`);
  const refused = async (name: string, content: Buffer) => {
    await choose(name, content);
    const message = await text('[data-testid="rec-error"]');
    report[`recusa ${name}`] = message;
    return message;
  };
  // A fila do falso é rápida, mas o commit dela pode levar junto os arquivos da importação seguinte.
  const transcribed = () =>
    until(`[...document.querySelectorAll('[data-testid="meeting-transcript"]')].length === ${meetings().length}
      && [...document.querySelectorAll('[data-testid="meeting-transcript"]')].every((el) => el.dataset.state === 'pronta')`);
  /** Importa e devolve quantos segundos de áudio foram parar no mic.wav. */
  const imported = async (name: string, content: Buffer, date: string) => {
    await choose(name, content);
    await confirm(date);
    await closed();
    await transcribed();
    const wavPath = join(dir, 'reunioes', date.replace('T', '-').replace(':', ''), 'mic.wav');
    return existsSync(wavPath) ? (statSync(wavPath).size - 44) / 2 / SAMPLE_RATE : 0;
  };

  try {
    await probeDecoderWindow(source, report, checks);
    // Só aqui: a mediabunny é de desenvolvimento e não vai no app instalado, que não abriria com o import no topo.
    const { checkTimeGaps } = await import('./smoke-import-gaps');
    await checkTimeGaps(source, (mimeType) => js<Recording>(record(mimeType, 3, true, false)), report, checks);
    checks['textoRecusado'] = (await refused('texto.mp3', Buffer.from('isto não é áudio '.repeat(200)))).includes('Não reconheci');
    const silent = await js<Recording>(record('video/mp4', 2, false, true));
    if (silent) checks['videoSemAudioRecusado'] = (await refused('mudo.mp4', Buffer.from(silent.bytes))).includes('não tem trilha de áudio');
    checks['nadaCriado'] = meetings().length === 0;

    // Cortado ao meio, o cabeçalho ainda declara os 3 segundos: avisa e importa o que há.
    await choose('cortado.wav', wav(3).subarray(0, 44 + 44_100 * 4));
    checks['avisaIncompleto'] = (await text('[data-testid="import-warning"]')).includes('parece incompleto');
    await shot('importar-audio-incompleto');
    await confirm('2026-12-28T09:00');
    await closed();
    await transcribed();
    checks['importaIncompleto'] = meetings().join() === '2026-12-28-0900';

    await choose('reuniao.wav', wav(3));
    checks['semAvisoNoInteiro'] = !(await js<boolean>(`(${waitFor})('[data-testid="import-date"]').then(() => !!document.querySelector('[data-testid="import-warning"]'))`));
    checks['sugereDataDoArquivo'] = (await js<string>(`(${waitFor})('[data-testid="import-date"]').then((el) => el.value)`)) === '2026-12-23T08:15';
    await shot('importar-audio-dialogo');
    await click('[data-testid="import-cancel"]');
    await closed();

    report['segundos wav'] = await imported('reuniao.wav', wav(3), '2026-12-20T09:00');
    checks['wavInteiro'] = Math.abs((report['segundos wav'] as number) - 3) < 0.1;

    for (const [name, mimeType, video, date] of [
      ['chamada.m4a', 'audio/mp4;codecs=mp4a.40.2', false, '2026-12-21T10:00'],
      ['tela.mp4', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', true, '2026-12-22T11:00'],
    ] as const) {
      const recorded = await js<Recording>(record(mimeType, 3, true, video));
      if (!recorded) {
        report[name] = `o MediaRecorder não grava ${mimeType}: não medido`;
        continue;
      }
      report[`segundos ${name}`] = await imported(name, Buffer.from(recorded.bytes), date);
      report[`referência ${name}`] = recorded.seconds;
      // Folga para o enchimento do codificador, que cada decodificador apara de um jeito.
      checks[`${name}Inteiro`] = recorded.seconds > 1 && Math.abs((report[`segundos ${name}`] as number) - recorded.seconds) < 0.2;
    }

    const first = join(dir, 'reunioes', '2026-12-20-0900');
    const meta = readFileSync(join(first, 'meta.yaml'), 'utf8');
    checks['ficha'] = meta.includes('importedFrom: audio') && meta.includes('mode: presencial');
    checks['semMarcaNemCopia'] = !readdirSync(first).some((file) => file.endsWith('.part') || file === 'reuniao.wav');
    checks['seloImportada'] = (await text('[data-testid="meeting-item"]')).includes('Gravação importada');
    checks['transcrita'] = await transcribed();
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
    checks['umCommitPorImportacao'] = git('log', '--format=%s').split('\n').filter((s) => s.startsWith('reunioes: importa a gravação')).length === meetings().length;
    checks['audioForaDoGit'] = !git('ls-files').includes('.wav');
    await shot('importar-audio-lista');
    await click('[data-testid="import-menu"]');
    await shot('importar-audio-menu');
    await click('[data-testid="import-menu"]');

    // Cancelar no meio de um arquivo longo: nada fica, e a próxima importação funciona.
    const before = meetings();
    await choose('longo.wav', wav(1_200));
    await confirm('2026-12-24T09:00');
    checks['mostraAndamento'] = await has('.andamento');
    checks['andou'] = await until(`Number(document.querySelector('[data-testid="import-progress"]')?.value) > 0`);
    await shot('importar-audio-andamento');
    await click('[data-testid="import-cancel"]');
    await closed();
    checks['canceladoNaoDeixaNada'] = meetings().join() === before.join();
    checks['semJanelaEscondida'] = (await import('electron')).BrowserWindow.getAllWindows().every((w) => w.webContents.getURL() !== DECODER_URL);

    // A mais antiga é a do WAV, a última da lista: toca, com player.
    await js(`[...document.querySelectorAll('[data-testid="open-transcript"]')].at(-1).click()`);
    checks['semAvisoDeSemAudio'] = await js<boolean>(`new Promise((r) => setTimeout(() => r(!document.querySelector('.sem-audio')), 1000))`);
    await shot('importar-audio-transcricao');

    // A tela recarrega no meio: a conversão para e não fica nada. Pela API, que serve em qualquer tela.
    chosen.path = join(source, 'longo.wav');
    await js(`(async () => {
      const [project] = await window.api.projects.list();
      window.__andou = 0;
      window.api.meetings.onImportProgress((fraction) => (window.__andou = fraction));
      await window.api.meetings.chooseRecording(project.id);
      void window.api.meetings.importRecording(project.id, '2026-12-25T09:00:00.000Z');
    })()`);
    checks['andouDeNovo'] = await until('window.__andou > 0');
    await new Promise<void>((done) => {
      win.webContents.once('did-finish-load', () => done());
      win.webContents.reload();
    });
    for (let i = 0; i < 100 && meetings().join() !== before.join(); i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 1_000));
    checks['recarregarNaoDeixaNada'] = meetings().join() === before.join();
  } finally {
    rmSync(source, { recursive: true, force: true });
  }
}
