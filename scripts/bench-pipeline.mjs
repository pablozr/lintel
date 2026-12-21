// Mede a passada final de uma reunião de ponta a ponta, com os adapters de verdade: o eco e a
// diarização em utilityProcess, por isso roda dentro do Electron. Cronometra cada fase (VAD, eco,
// Whisper por janela, diarização por trilha, montagem), a CPU da máquina em cada uma e, com
// --detalhe, os custos fixos (abrir processo, carregar modelo). Com a verdade da reunião, mede a
// qualidade: WER por trilha e acerto de falantes nas trilhas diarizadas.
//
// Uso: node scripts/bench-pipeline.mjs <pasta-do-projeto> <id-da-reuniao> [opções]
//   --modelo <nome>      modelo da passada (padrão: parakeet; turbo, medium ou small para o Whisper)
//   --modelos <pasta>    onde ficam os modelos (padrão: %APPDATA%/Lintel/modelos)
//   --verdade <json>     [[falante, início s, fim s, texto], ...] para o WER e o acerto de falantes
//   --falantes <trilha>=<n>  número de falantes conhecido, como no meta.yaml
//   --saida <json>       grava o resultado completo (fases, janelas, CPU, qualidade)
//   --comparar <json>    a transcricao.json de outra rodada: diferença de palavras contra ela
//   --detalhe            mede também os custos fixos (processo, carga de modelo, diarização por dentro)
//   --so-falantes <json> retoma do checkpoint final de outra rodada (--saida) sem os falantes: só a
//                        diarização roda de novo, sobre as mesmas palavras
//   --embedding <onnx>   outro modelo de falante, já na pasta dos modelos, no lugar do ERes2Net
//   --threads <T>/<D>    troca as threads do plano da máquina (transcrição/diarização), para comparar planos
// O relatório traz também a folga do PC: um processo de prioridade normal (este, o do Node) mede o
// atraso de um timer de 10 ms e quanto uma conta fixa demora, antes e durante a passada.
// Precisa de `npm run fetch:whisper` antes. Apaga a transcrição e o mic-sem-eco.wav da reunião antes de rodar.
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const work = join(root, 'node_modules', '.cache', 'lintel-bench-pipeline');

// ---------------------------------------------------------------- lado do Node: build, Electron e relatório

async function nodeMain() {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(name);
    return i === -1 ? null : (args.splice(i, 2)[1] ?? null);
  };
  const config = {
    model: flag('--modelo') ?? 'parakeet',
    modelsDir: resolve(flag('--modelos') ?? join(process.env.APPDATA ?? '', 'Lintel', 'modelos')),
    truth: flag('--verdade'),
    speakers: flag('--falantes'),
    out: flag('--saida'),
    compare: flag('--comparar'),
    detail: args.includes('--detalhe'),
    speakersOnly: flag('--so-falantes'),
    embedding: flag('--embedding'),
    threads: flag('--threads'),
  };
  const [projectDir, meetingId] = args.filter((a) => !a.startsWith('--'));
  if (!projectDir || !meetingId) {
    console.error('Uso: node scripts/bench-pipeline.mjs <pasta-do-projeto> <id-da-reuniao> [--modelo parakeet] [--verdade v.json] [--saida r.json] [--detalhe]');
    process.exit(1);
  }
  config.projectDir = resolve(projectDir);
  config.meetingId = meetingId;
  config.workerDir = work;

  await buildBundles();
  const configPath = join(work, 'config.json');
  writeFileSync(configPath, JSON.stringify(config));
  const electron = (await import('electron')).default;
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  // 5 s parado antes, como referência do que este PC já sofre com os outros programas abertos.
  const before = responsiveness();
  await new Promise((r) => setTimeout(r, 5_000));
  const idle = before.stop();
  const during = responsiveness();
  const output = await new Promise((done, fail) => {
    const child = spawn(electron, [join(root, 'scripts', 'bench-pipeline.mjs'), '--config', configPath], { env, cwd: root });
    let stdout = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      for (const line of String(chunk).split('\n')) if (line.startsWith('PROGRESSO ')) process.stdout.write(`${line.slice(10)}\n`);
    });
    child.stderr.on('data', (chunk) => process.stderr.write(chunk));
    child.on('error', fail);
    child.on('exit', (code) => {
      const line = stdout.split('\n').find((l) => l.startsWith('RESULTADO '));
      if (code !== 0 || !line) fail(new Error(`O Electron saiu com o código ${code}.`));
      else done(JSON.parse(line.slice(10)));
    });
  });

  output.responsiveness = { idle, during: during.stop() };
  const dir = join(config.projectDir, 'reunioes', meetingId);
  const transcript = JSON.parse(readFileSync(join(dir, 'transcricao.json'), 'utf8'));
  if (config.truth) output.quality = quality(transcript, JSON.parse(readFileSync(config.truth, 'utf8')), output.mode);
  if (config.compare) output.compared = compareTranscripts(JSON.parse(readFileSync(config.compare, 'utf8')), transcript);
  report(output);
  if (config.out) {
    writeFileSync(config.out, JSON.stringify(output, null, 2));
    copyFileSync(join(dir, 'transcricao.json'), config.out.replace(/\.json$/, '.transcricao.json'));
  }
}

/**
 * A folga do PC para quem está usando: a cada 10 ms, o atraso do timer (o que trava a interface) e,
 * a cada 100 ms, o tempo de uma conta fixa (o que fica lento quando o núcleo está dividido).
 */
function responsiveness() {
  const lags = [];
  const works = [];
  let last = performance.now();
  let tick = 0;
  let stopped = false;
  const loop = () => {
    if (stopped) return;
    const now = performance.now();
    lags.push(now - last - 10);
    if (++tick % 10 === 0) {
      const t0 = performance.now();
      let x = 0;
      for (let i = 0; i < 300_000; i++) x += Math.sqrt(i) * Math.sin(i);
      if (x === 42) console.log(x);
      works.push(performance.now() - t0);
    }
    last = performance.now();
    setTimeout(loop, 10);
  };
  setTimeout(loop, 10);
  const pct = (list, p) => {
    const sorted = [...list].sort((a, b) => a - b);
    return sorted.length ? Number(sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))].toFixed(1)) : 0;
  };
  return {
    stop() {
      stopped = true;
      return {
        lagMs: { p50: pct(lags, 50), p95: pct(lags, 95), p99: pct(lags, 99), max: pct(lags, 100), over50: lags.filter((l) => l > 50).length },
        workMs: { p50: pct(works, 50), p95: pct(works, 95) },
      };
    },
  };
}

async function buildBundles() {
  const { build } = await import('esbuild');
  mkdirSync(work, { recursive: true });
  const meetings = './src/main/modules/meetings';
  const shared = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], packages: 'external', logLevel: 'error' };
  await Promise.all([
    build({
      ...shared,
      stdin: {
        contents: [
          `export { transcribeMeeting } from '${meetings}/usecases/transcribe-meeting';`,
          `export { WhisperTranscriber } from '${meetings}/adapters/whisper-transcriber';`,
          `export { ParakeetTranscriber } from '${meetings}/adapters/parakeet-transcriber';`,
          `export { SherpaDiarizer } from '${meetings}/adapters/sherpa-diarizer';`,
          `export { WebRtcEchoCanceller } from '${meetings}/adapters/webrtc-echo-canceller';`,
          `export { FsMeetingFiles } from '${meetings}/adapters/fs-meeting-files';`,
          `export { MemoryVoiceStore } from '${meetings}/adapters/memory-voice-store';`,
          `export { packSpans } from '${meetings}/domain/speakers';`,
          `export { readMachine } from '${meetings}/adapters/electron-machine';`,
          `export { planWork } from '${meetings}/domain/machine';`,
        ].join('\n'),
        resolveDir: root,
        loader: 'ts',
      },
      outfile: join(work, 'pipeline.cjs'),
    }),
    build({ ...shared, entryPoints: [join(root, 'src/main/modules/meetings/adapters/diarize-worker.ts')], outfile: join(work, 'diarize-worker.js') }),
    build({ ...shared, entryPoints: [join(root, 'src/main/modules/meetings/adapters/echo-worker.ts')], outfile: join(work, 'echo-worker.js') }),
    build({ ...shared, entryPoints: [join(root, 'src/main/modules/meetings/adapters/parakeet-worker.ts')], outfile: join(work, 'parakeet-worker.js') }),
  ]);
  // Os processos que só o --detalhe usa: um vazio (custo de abrir) e um que abre a diarização por dentro.
  writeFileSync(join(work, 'empty-worker.js'), `process.parentPort.once('message', () => process.parentPort.postMessage('ok'));\n`);
  writeFileSync(join(work, 'probe-worker.js'), PROBE_WORKER);
}

// ---------------------------------------------------------------- lado do Electron: a passada medida

async function electronMain() {
  const { app, utilityProcess } = await import('electron');
  const config = JSON.parse(readFileSync(process.argv[process.argv.indexOf('--config') + 1], 'utf8'));
  app.on('window-all-closed', () => {});
  await app.whenReady();
  try {
    const result = await runPipeline(config, utilityProcess);
    process.stdout.write(`RESULTADO ${JSON.stringify(result)}\n`);
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
}

async function runPipeline(config, utilityProcess) {
  const p = await import(pathToFileURL(join(config.workerDir, 'pipeline.cjs')).href);
  const { transcribeMeeting, WhisperTranscriber, ParakeetTranscriber, SherpaDiarizer, WebRtcEchoCanceller, FsMeetingFiles, MemoryVoiceStore, readMachine, planWork } = p.default ?? p;
  const dir = join(config.projectDir, 'reunioes', config.meetingId);
  for (const file of ['transcricao.json', 'transcricao.md', 'mic-sem-eco.wav', 'mic-sem-eco.wav.part']) rmSync(join(dir, file), { force: true });
  const meta = readFileSync(join(dir, 'meta.yaml'), 'utf8');
  const mode = /mode:\s*(\w+)/.exec(meta)?.[1] ?? 'online';

  const cpu = cpuSampler();
  const spans = [];
  const started = performance.now();
  const timed = async (phase, detail, fn) => {
    const start = performance.now();
    const before = cpu.mark();
    try {
      return await fn();
    } finally {
      const end = performance.now();
      spans.push({ phase, ...detail, startMs: start - started, endMs: end - started, ms: end - start, cpu: cpu.since(before) });
    }
  };

  const whisper = new ParakeetTranscriber(
    new WhisperTranscriber(join(root, 'resources', 'whisper'), config.modelsDir),
    join(config.workerDir, 'parakeet-worker.js'),
    config.modelsDir,
  );
  // O modelo de --embedding já está na pasta: o tamanho dele basta para o download não começar.
  const embedding = config.embedding && { file: config.embedding, bytes: statSync(join(config.modelsDir, config.embedding)).size, sha256: '', url: '' };
  const diarizer = new SherpaDiarizer(join(config.workerDir, 'diarize-worker.js'), config.modelsDir, embedding || undefined);
  const echo = new WebRtcEchoCanceller(join(config.workerDir, 'echo-worker.js'));
  const files = new FsMeetingFiles();
  let plan = null;
  const forced = config.threads ? config.threads.split('/').map(Number) : null;
  // Cada port medido por fora, sem mexer no adapter: o que o caso de uso chama é o que conta.
  const deps = {
    git: { commit: () => timed('montagem', { what: 'commit' }, async () => {}) },
    clock: { now: () => new Date() },
    voices: new MemoryVoiceStore(),
    benchmark: { get: () => ({ model: config.model, rtf: {} }), set: () => {} },
    notify: () => {},
    denoise: () => false,
    // A máquina de verdade, como no app: o plano de trabalho sai no relatório.
    machine: async () => {
      const info = await readMachine();
      plan = { info, ...planWork(info, null), ...(forced ? { transcribeThreads: forced[0], diarizeThreads: forced[1], forced: true } : {}) };
      return info;
    },
    transcriber: {
      prepare: (...a) => timed('preparo', { what: 'whisper' }, () => whisper.prepare(...a)),
      speech: (path, signal) => timed('vad', { track: trackOf(path) }, () => whisper.speech(path, signal)),
      transcribe: (path, window, options, signal) =>
        timed('whisper', { track: window.track ?? trackOf(path), audioMs: window.endMs - window.startMs }, () =>
          whisper.transcribe(path, window, forced ? { ...options, threads: forced[0] } : options, signal),
        ),
      measure: (...a) => whisper.measure(...a),
    },
    diarizer: {
      prepare: (...a) => timed('preparo', { what: 'diarizacao' }, () => diarizer.prepare(...a)),
      diarize: (path, options, signal) =>
        timed('diarizacao', { track: trackOf(path), audioMs: options.speech.reduce((s, w) => s + w.endMs - w.startMs, 0) }, () =>
          diarizer.diarize(path, forced ? { ...options, threads: forced[1] } : options, signal),
        ),
    },
    echo: { cancel: (input, progress, signal) => timed('eco', {}, () => echo.cancel(input, progress, signal)) },
    files: new Proxy(files, {
      get(target, key) {
        const value = target[key];
        if (key === 'writeText') return (...a) => timed('montagem', { what: 'escrever' }, () => value.apply(target, a));
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }),
  };
  const speakers = config.speakers ? Object.fromEntries([config.speakers.split('=')].map(([t, n]) => [t, Number(n)])) : null;
  if (speakers) writeFileSync(join(dir, 'meta.yaml'), `${meta.replace(/\nspeakers:[\s\S]*$/, '')}\nspeakers:\n${Object.entries(speakers).map(([t, n]) => `  ${t}: ${n}`).join('\n')}\n`);

  // O modelo entra pelo checkpoint, como numa passada que começou com ele: o caso de uso não escolhe outro.
  let checkpoint = { stage: 'modelo', model: config.model, windows: null, words: [] };
  if (config.speakersOnly) {
    const saved = JSON.parse(readFileSync(config.speakersOnly, 'utf8')).checkpoint;
    checkpoint = { ...saved, stage: 'trechos', speakers: undefined };
  }
  let lastLine = '';
  const ctx = {
    get checkpoint() {
      return checkpoint;
    },
    save(cp, progress) {
      checkpoint = JSON.parse(JSON.stringify(cp));
      const line = `${cp.stage} ${Math.round(progress * 100)}%`;
      if (line !== lastLine && (progress === 0 || progress === 1 || cp.stage !== lastLine.split(' ')[0])) process.stdout.write(`PROGRESSO ${line}\n`);
      lastLine = line;
    },
    signal: new AbortController().signal,
  };
  const before = cpu.mark();
  await transcribeMeeting(deps, { projectDir: config.projectDir, meetingId: config.meetingId }, ctx);
  const totalMs = performance.now() - started;
  const result = {
    meeting: config.meetingId,
    mode,
    model: config.model,
    machine: { cpu: cpus()[0]?.model.trim(), threads: cpus().length, plan },
    totalMs,
    totalCpu: cpu.since(before),
    speechMs: checkpoint.windows.reduce((s, w) => s + w.endMs - w.startMs, 0),
    windows: checkpoint.windows.length,
    echo: Boolean(checkpoint.echo),
    spans,
    // As palavras e os turnos, para o --so-falantes de outra rodada. Sem áudio nem embeddings.
    checkpoint,
  };
  cpu.stop();
  if (config.detail) result.detail = await measureFixedCosts(config, utilityProcess, checkpoint, dir, p);
  return result;
}

function trackOf(path) {
  return /sistema/.test(path) ? 'sistema' : 'mic';
}

/** A CPU da máquina inteira, amostrada a cada 200 ms: média de ocupação de todos os núcleos entre duas marcas. */
function cpuSampler() {
  const samples = [];
  const read = () => cpus().reduce((acc, c) => ({ busy: acc.busy + c.times.user + c.times.sys + c.times.irq, total: acc.total + c.times.user + c.times.sys + c.times.irq + c.times.idle + c.times.nice }), { busy: 0, total: 0 });
  const timer = setInterval(() => samples.push(read()), 200);
  return {
    mark: () => read(),
    since: (from) => {
      const now = read();
      const total = now.total - from.total;
      return total > 0 ? Math.round(((now.busy - from.busy) / total) * 1000) / 10 : 0;
    },
    stop: () => clearInterval(timer),
  };
}

/** Os custos fixos: abrir um utilityProcess, carregar o Whisper e a diarização por dentro. */
async function measureFixedCosts(config, utilityProcess, checkpoint, dir, p) {
  const detail = {};
  // Abrir um utilityProcess vazio e receber a primeira mensagem.
  const t0 = performance.now();
  await new Promise((done) => {
    const child = utilityProcess.fork(join(config.workerDir, 'empty-worker.js'), [], { stdio: 'ignore' });
    child.once('spawn', () => {
      detail.utilitySpawnMs = performance.now() - t0;
      child.postMessage('oi');
    });
    child.once('message', () => {
      detail.utilityRoundTripMs = performance.now() - t0;
      child.kill();
      done();
    });
  });
  // O whisper-cli sem -np imprime os tempos dele: carga do modelo, encoder, decoder.
  const window = checkpoint.windows[0];
  const { spawnSync } = await import('node:child_process');
  const { availableParallelism } = await import('node:os');
  const clip = join(config.workerDir, 'janela.wav');
  const source = window.track === 'mic' && checkpoint.echo ? join(dir, 'mic-sem-eco.wav') : join(dir, `${window.track}.wav`);
  const pcm = readFileSync(source);
  const from = 44 + Math.floor(window.startMs) * 32;
  const data = pcm.subarray(from, from + Math.ceil(window.endMs - window.startMs) * 32);
  const header = Buffer.from(pcm.subarray(0, 44));
  header.writeUInt32LE(36 + data.length, 4);
  header.writeUInt32LE(data.length, 40);
  writeFileSync(clip, Buffer.concat([header, data]));
  const models = { turbo: 'ggml-large-v3-turbo-q8_0.bin', medium: 'ggml-medium-q5_0.bin', small: 'ggml-small-q5_1.bin' };
  const bin = join(root, 'resources', 'whisper');
  const run = spawnSync(join(bin, 'whisper-cli.exe'), ['-m', join(config.modelsDir, models[config.model]), '-f', clip, '-l', 'pt', '--vad', '-vm', join(config.modelsDir, 'ggml-silero-v6.2.0.bin'), '-ml', '1', '-sow', '-mc', '0', '-t', String(Math.max(1, Math.min(8, availableParallelism() - 1)))], { cwd: bin, encoding: 'utf8' });
  const timing = (name) => Number(new RegExp(`${name} time =\\s*([\\d.]+) ms`).exec(run.stderr)?.[1] ?? NaN);
  detail.whisper = { audioMs: window.endMs - window.startMs, load: timing('load'), mel: timing('mel'), encode: timing('encode'), decode: timing('decode'), batchd: timing('batchd'), prompt: timing('prompt'), total: timing('total'), system: /system_info:.*$/m.exec(run.stderr)?.[0] };
  // A diarização por dentro: ler o áudio, carregar os modelos, processar, centroides.
  const track = checkpoint.speakers ? Object.keys(checkpoint.speakers)[0] : null;
  if (track) {
    const speech = checkpoint.windows.filter((w) => w.track === track).flatMap((w) => w.speech ?? [w]);
    const path = track === 'mic' && checkpoint.echo ? join(dir, 'mic-sem-eco.wav') : join(dir, `${track}.wav`);
    detail.diarization = await new Promise((done, fail) => {
      const child = utilityProcess.fork(join(config.workerDir, 'probe-worker.js'), [], { stdio: 'inherit' });
      child.once('spawn', () =>
        child.postMessage({
          wavPath: path,
          packed: p.packSpans(speech),
          segmentationModel: join(config.modelsDir, 'pyannote-segmentation-3.0.onnx'),
          embeddingModel: join(config.modelsDir, config.embedding ?? '3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k.onnx'),
          threads: Number(process.env.BENCH_DIARIZE_THREADS ?? Math.max(1, Math.min(4, availableParallelism() - 1))),
        }),
      );
      child.once('message', (m) => {
        child.kill();
        if (m.error) fail(new Error(m.error));
        else done(m);
      });
    });
  }
  return detail;
}

const PROBE_WORKER = `
const { readFileSync } = require('node:fs');
const { OfflineSpeakerDiarization, SpeakerEmbeddingExtractor } = require('sherpa-onnx-node');
process.parentPort.once('message', ({ data: job }) => {
  try {
    const out = {};
    let t = performance.now();
    const wav = readFileSync(job.wavPath);
    const last = job.packed[job.packed.length - 1];
    const total = Math.round(((last.packedMs + last.lengthMs) * 16000) / 1000);
    const samples = new Float32Array(total);
    for (const span of job.packed) {
      const from = Math.round((span.sourceMs * 16000) / 1000), n = Math.round((span.lengthMs * 16000) / 1000), at = Math.round((span.packedMs * 16000) / 1000);
      for (let i = 0; i < n && at + i < total; i++) samples[at + i] = wav.readInt16LE(44 + (from + i) * 2) / 32768;
    }
    out.audioSec = total / 16000;
    out.readMs = performance.now() - t;
    const mk = (ratio) => new OfflineSpeakerDiarization({
      segmentation: { pyannote: { model: job.segmentationModel, ...(ratio ? { windowShiftRatio: ratio } : {}) }, numThreads: job.threads },
      embedding: { model: job.embeddingModel, numThreads: job.threads },
      clustering: { numClusters: -1, threshold: 0.5 }, minDurationOn: 0.3, minDurationOff: 0.5,
    });
    t = performance.now(); const engine = mk(); out.loadMs = performance.now() - t;
    t = performance.now(); const turns = engine.process(samples); out.processMs = performance.now() - t;
    out.turns = turns.length;
    // O embedding sozinho: o áudio colado uma vez, em pedaços de 10 s. A segmentação e o clustering são o resto.
    const ex = new SpeakerEmbeddingExtractor({ model: job.embeddingModel, numThreads: job.threads });
    t = performance.now(); let n = 0;
    for (let at = 0; at + 16000 <= total; at += 160000) {
      const s = ex.createStream(); s.acceptWaveform({ sampleRate: 16000, samples: samples.slice(at, Math.min(total, at + 160000)) }); s.inputFinished();
      if (ex.isReady(s)) { ex.compute(s, false); n++; }
    }
    out.embedOnceMs = performance.now() - t; out.embedOnceChunks = n;
    process.parentPort.postMessage(out);
  } catch (e) { process.parentPort.postMessage({ error: String(e && e.message || e) }); }
});
`;

// ---------------------------------------------------------------- qualidade

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Distância de edição por palavra, com a contagem de substituições, remoções e inserções. */
function editDistance(ref, hyp) {
  const n = ref.length;
  const m = hyp.length;
  let prev = new Uint32Array(m + 1).map((_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = new Uint32Array(m + 1);
    cur[0] = i;
    for (let j = 1; j <= m; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[m];
}

const SPEAKER_TRACK = { online: { A: 'mic', B: 'sistema', C: 'sistema' } };

function quality(transcript, truth, mode) {
  const trackOfTruth = (who) => (mode === 'online' ? SPEAKER_TRACK.online[who] : 'mic');
  const out = { wer: {}, speakers: {} };
  for (const track of ['mic', 'sistema']) {
    const ref = truth.filter((t) => trackOfTruth(t[0]) === track).flatMap((t) => normalize(t[3] ?? ''));
    const segs = transcript.segmentos.filter((s) => s.trilha === track);
    if (!ref.length && !segs.length) continue;
    const hyp = segs.flatMap((s) => normalize(s.texto));
    if (ref.length) out.wer[track] = { wer: Math.round((editDistance(ref, hyp) / ref.length) * 10000) / 100, refWords: ref.length, hypWords: hyp.length };
    // Acerto de falantes: cada palavra no tempo da frase verdadeira; os clusters vão para o rótulo com que mais coincidem.
    const diarized = segs.filter((s) => /:\d+$/.test(s.falante));
    if (!diarized.length) continue;
    const words = diarized.flatMap((s) => s.palavras.map((w) => ({ at: (w.inicioMs + w.fimMs) / 2000, speaker: s.falante })));
    const counts = new Map();
    let covered = 0;
    const labeled = words.map((w) => {
      const t = truth.find((x) => trackOfTruth(x[0]) === track && w.at >= x[1] - 0.3 && w.at <= x[2] + 0.3);
      if (!t) return null;
      covered++;
      const key = `${w.speaker}|${t[0]}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return { speaker: w.speaker, truth: t[0] };
    });
    const clusters = [...new Set(words.map((w) => w.speaker))];
    const labels = [...new Set(truth.filter((x) => trackOfTruth(x[0]) === track).map((x) => x[0]))];
    // A melhor atribuição um para um entre clusters e rótulos, por força bruta: são poucos dos dois lados.
    let best = { hits: -1, map: {} };
    const assign = (i, used, map, hits) => {
      if (i === clusters.length) {
        if (hits > best.hits) best = { hits, map: { ...map } };
        return;
      }
      assign(i + 1, used, map, hits);
      for (const label of labels) {
        if (used.has(label)) continue;
        used.add(label);
        map[clusters[i]] = label;
        assign(i + 1, used, map, hits + (counts.get(`${clusters[i]}|${label}`) ?? 0));
        delete map[clusters[i]];
        used.delete(label);
      }
    };
    assign(0, new Set(), {}, 0);
    out.speakers[track] = {
      accuracy: covered ? Math.round((best.hits / covered) * 10000) / 100 : null,
      words: covered,
      clusters: clusters.length,
      truthSpeakers: labels.length,
      map: best.map,
      unmatched: labeled.filter(Boolean).length - covered,
    };
  }
  return out;
}

function compareTranscripts(a, b) {
  const out = {};
  for (const track of ['mic', 'sistema']) {
    const ref = a.segmentos.filter((s) => s.trilha === track).flatMap((s) => normalize(s.texto));
    const hyp = b.segmentos.filter((s) => s.trilha === track).flatMap((s) => normalize(s.texto));
    if (ref.length) out[track] = Math.round((editDistance(ref, hyp) / ref.length) * 10000) / 100;
  }
  return out;
}

// ---------------------------------------------------------------- relatório

function report(r) {
  const s = (ms) => `${(ms / 1000).toFixed(1)} s`;
  const sum = (phase) => r.spans.filter((x) => x.phase === phase).reduce((a, x) => a + x.ms, 0);
  const cpuOf = (phase) => {
    const list = r.spans.filter((x) => x.phase === phase);
    const ms = list.reduce((a, x) => a + x.ms, 0);
    return ms ? `${(list.reduce((a, x) => a + x.cpu * x.ms, 0) / ms).toFixed(0)}%` : '-';
  };
  console.log(`\n${r.meeting} (${r.mode}), modelo ${r.model}, ${r.machine.cpu}, ${r.machine.threads} threads`);
  console.log(`fala: ${s(r.speechMs)} em ${r.windows} janelas; eco: ${r.echo ? 'sim' : 'não'}\n`);
  console.log('fase          tempo      CPU');
  for (const phase of ['preparo', 'eco', 'vad', 'whisper', 'diarizacao', 'montagem'])
    console.log(`${phase.padEnd(12)} ${s(sum(phase)).padStart(8)}   ${cpuOf(phase).padStart(4)}`);
  const accounted = r.spans.reduce((a, x) => a + x.ms, 0);
  console.log(`${'(sobreposto)'.padEnd(12)} ${s(Math.max(0, accounted - r.totalMs)).padStart(8)}`);
  console.log(`${'total'.padEnd(12)} ${s(r.totalMs).padStart(8)}   ${`${r.totalCpu.toFixed(0)}%`.padStart(4)}`);
  console.log('\nWhisper por janela:');
  for (const w of r.spans.filter((x) => x.phase === 'whisper'))
    console.log(`  ${w.track.padEnd(8)} áudio ${s(w.audioMs).padStart(7)}  levou ${s(w.ms).padStart(7)}  fator ${(w.ms / w.audioMs).toFixed(2)}  CPU ${w.cpu}%`);
  for (const d of r.spans.filter((x) => x.phase === 'diarizacao'))
    console.log(`Diarização ${d.track}: fala ${s(d.audioMs)}, levou ${s(d.ms)} (fator ${(d.ms / d.audioMs).toFixed(2)}), CPU ${d.cpu}%`);
  const plan = r.machine.plan;
  if (plan) console.log(`\nPlano: ${plan.tier}, ${plan.transcribeThreads} threads na transcrição e ${plan.diarizeThreads} na diarização, ${plan.parallel ? 'em paralelo' : 'uma depois da outra'}${plan.forced ? ' (forçado)' : ''}`);
  if (r.responsiveness) {
    const { idle, during } = r.responsiveness;
    const line = (x) => `timer atrasa p50 ${x.lagMs.p50} ms, p95 ${x.lagMs.p95}, p99 ${x.lagMs.p99}, máx ${x.lagMs.max} (${x.lagMs.over50} acima de 50 ms); conta fixa p50 ${x.workMs.p50} ms, p95 ${x.workMs.p95}`;
    console.log(`Folga do PC antes:   ${line(idle)}`);
    console.log(`Folga do PC durante: ${line(during)}`);
  }
  if (r.detail) console.log('\nCustos fixos:', JSON.stringify(r.detail, null, 2));
  if (r.quality) console.log('\nQualidade:', JSON.stringify(r.quality, null, 2));
  if (r.compared) console.log('\nDiferença de palavras contra a outra rodada (%):', JSON.stringify(r.compared));
}

// No fim do arquivo: as constantes de cima já existem quando um dos lados começa.
// No Electron, o módulo principal não pode esperar o `ready` no topo: o `ready` espera o módulo terminar.
if (process.versions.electron) void electronMain();
else await nodeMain();
