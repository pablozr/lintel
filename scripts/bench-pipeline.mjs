// Mede a passada final de uma reunião de ponta a ponta, com os adapters de verdade: o eco e a
// diarização em utilityProcess, por isso roda dentro do Electron. Cronometra cada fase (VAD, eco,
// Whisper por janela, diarização por trilha, montagem), a CPU da máquina em cada uma e, com
// --detalhe, os custos fixos (abrir processo, carregar modelo). Com a verdade da reunião, mede a
// qualidade: WER por trilha, e acerto de falantes e DER nas trilhas diarizadas (`evals/audio/metricas.ts`).
//
// Uso: node scripts/bench-pipeline.mjs <pasta-do-projeto> <id-da-reuniao> [opções]
//   --modelo <nome>      modelo da passada (padrão: parakeet; turbo, medium ou small para o Whisper)
//   --modelos <pasta>    onde ficam os modelos (padrão: %APPDATA%/Lintel/modelos)
//   --verdade <json>     [[falante, início s, fim s, texto, trilha?], ...] para o WER, o DER e o acerto de falantes
//   --falantes <trilha>=<n>  número de falantes conhecido, como no meta.yaml
//   --saida <json>       grava o resultado completo (fases, janelas, CPU, qualidade)
//   --comparar <json>    a transcricao.json de outra rodada: diferença de palavras contra ela
//   --detalhe            mede também os custos fixos (processo, carga de modelo, diarização por dentro)
//   --so-falantes <json> retoma do checkpoint final de outra rodada (--saida) sem os falantes: só a
//                        diarização roda de novo, sobre as mesmas palavras
//   --embedding <onnx>   outro modelo de falante, já na pasta dos modelos, no lugar do TitaNet
//   --sem-eco            o microfone segue como veio, sem cancelar o eco, para medir o que o cancelamento tira
//   --vocabulario a,b    os termos do vocabulário do projeto, que a transcrição prefere (ADR-0035)
//   --gpu                a passada na placa de vídeo, como a opção das configurações (ADR-0039)
//   --vozes <sqlite>     guarda os centroides nesse banco, para nomear depois (padrão: só na memória)
//   --threads <T>/<D>    troca as threads do plano da máquina (transcrição/diarização), para comparar planos
// O relatório traz também a folga do PC: um processo de prioridade normal (este, o do Node) mede o
// atraso de um timer de 10 ms e quanto uma conta fixa demora, antes e durante a passada.
// Precisa de `npm run fetch:whisper` antes. Roda numa cópia descartável da reunião.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse, stringify } from 'yaml';
import { electronMain, root, runElectron, withWorkspace } from '../evals/audio/electron.mjs';

// ---------------------------------------------------------------- lado do Node: build, Electron e relatório

async function nodeMain(work, audio) {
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
    voices: flag('--vozes'),
    gpu: args.includes('--gpu'),
    noEcho: args.includes('--sem-eco'),
    // Os termos do vocabulário, separados por vírgula (ADR-0035).
    vocabulary: flag('--vocabulario')?.split(',') ?? [],
  };
  const [projectDir, meetingId] = args.filter((a) => !a.startsWith('--'));
  if (!projectDir || !meetingId) {
    console.error('Uso: node scripts/bench-pipeline.mjs <pasta-do-projeto> <id-da-reuniao> [--modelo parakeet] [--verdade v.json] [--saida r.json] [--detalhe]');
    process.exitCode = 1;
    return;
  }
  config.sourceProject = resolve(projectDir);
  config.projectDir = audio;
  config.meetingId = meetingId;
  config.workerDir = work;
  const dir = prepareMeeting(config);
  await buildBundles(work);
  // 5 s parado antes, como referência do que este PC já sofre com os outros programas abertos.
  const before = responsiveness();
  await new Promise((r) => setTimeout(r, 5_000));
  const idle = before.stop();
  const during = responsiveness();
  let output;
  try {
    output = await runElectron(import.meta.url, config);
  } finally {
    const measured = during.stop();
    if (output) output.responsiveness = { idle, during: measured };
  }
  const transcript = JSON.parse(readFileSync(join(dir, 'transcricao.json'), 'utf8'));
  const metrics = (await import(pathToFileURL(join(work, 'metricas.cjs')).href)).default;
  if (config.truth) output.quality = metrics.qualidade(transcript, JSON.parse(readFileSync(config.truth, 'utf8')), output.mode, output.checkpoint.speakers);
  if (config.compare) output.compared = compareTranscripts(metrics, JSON.parse(readFileSync(config.compare, 'utf8')), transcript);
  report(output);
  if (config.out) {
    writeFileSync(config.out, JSON.stringify(output, null, 2));
    copyFileSync(join(dir, 'transcricao.json'), transcriptPath(config.out));
  }
}

export function transcriptPath(out) {
  return out.replace(/\.json$/i, '') + '.transcricao.json';
}

export function prepareMeeting(config) {
  const { sourceProject, projectDir, meetingId, speakers, out, voices } = config;
  if (!meetingId || /^[.]|[\\/:]/.test(meetingId)) throw new Error('Id de reunião inválido.');
  const source = realpathSync(join(sourceProject, 'reunioes', meetingId));
  for (const path of [out, out && transcriptPath(out), voices]) {
    if (!path) continue;
    const target = lstatSync(path, { throwIfNoEntry: false });
    if (realpathSync(dirname(resolve(path))) === source || target?.isSymbolicLink() || target?.nlink > 1)
      throw new Error('Escolha uma saída sem links fora da reunião.');
  }
  const meta = parse(readFileSync(join(source, 'meta.yaml'), 'utf8'));
  if (meta?.id !== meetingId || typeof meta.startedAt !== 'string') throw new Error('Metadados da reunião inválidos.');
  config.mode = meta.mode ?? 'online';
  if (speakers) {
    const match = /^(mic|sistema)=([1-9]\d*)$/.exec(speakers);
    if (!match || !Number.isSafeInteger(Number(match[2]))) throw new Error('Use --falantes mic=N ou sistema=N.');
    meta.speakers = { ...meta.speakers, [match[1]]: Number(match[2]) };
  }
  const dir = join(projectDir, 'reunioes', meetingId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'meta.yaml'), stringify(meta));
  for (const file of ['mic.wav', 'sistema.wav']) {
    if (existsSync(join(source, file))) copyFileSync(join(source, file), join(dir, file));
  }
  if (!existsSync(join(dir, 'mic.wav')) && !existsSync(join(dir, 'sistema.wav'))) throw new Error('Reunião sem áudio.');
  if (config.speakersOnly) {
    const saved = JSON.parse(readFileSync(config.speakersOnly, 'utf8'));
    const cp = saved.checkpoint;
    if ((saved.meeting && saved.meeting !== meetingId) || !Array.isArray(cp?.windows) || !Array.isArray(cp.words) ||
        cp.words.length !== cp.windows.length || cp.micPending || cp.windows.some((w) => !['mic', 'sistema'].includes(w.track)))
      throw new Error('O checkpoint precisa ter todas as janelas desta reunião transcritas.');
    config.model = cp.model ?? saved.model ?? config.model;
    const echo = Boolean(cp.echo && saved.echo !== false && !config.noEcho);
    config.checkpoint = { ...cp, echo, stage: 'trechos', speakers: undefined };
    if (echo && existsSync(join(source, 'mic-sem-eco.wav'))) copyFileSync(join(source, 'mic-sem-eco.wav'), join(dir, 'mic-sem-eco.wav'));
  }
  return dir;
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

async function buildBundles(work) {
  const { build } = await import('esbuild');
  const meetings = './src/main/modules/meetings';
  const shared = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], packages: 'external', logLevel: 'error' };
  await Promise.all([
    build({
      ...shared,
      stdin: {
        contents: [
          `export { transcribeMeeting } from '${meetings}/usecases/transcribe-meeting';`,
          `export { WhisperTranscriber, WHISPER_MODELS } from '${meetings}/adapters/whisper-transcriber';`,
          `export { ParakeetTranscriber } from '${meetings}/adapters/parakeet-transcriber';`,
          `export { SherpaDiarizer } from '${meetings}/adapters/sherpa-diarizer';`,
          `export { GpuTranscriber } from '${meetings}/adapters/gpu-transcriber';`,
          `export { GpuDiarizer } from '${meetings}/adapters/gpu-diarizer';`,
          `export { WebRtcEchoCanceller } from '${meetings}/adapters/webrtc-echo-canceller';`,
          `export { FsMeetingFiles } from '${meetings}/adapters/fs-meeting-files';`,
          `export { MemoryVoiceStore } from '${meetings}/adapters/memory-voice-store';`,
          `export { SqliteVoiceStore } from '${meetings}/adapters/sqlite-voice-store';`,
          `export { NoEchoCanceller } from '${meetings}/adapters/no-echo-canceller';`,
          `export { detectLeak, referenceShiftMs, LEAK_SEARCH_SAMPLES } from '${meetings}/domain/echo';`,
          `export { packSpans, meetingKey } from '${meetings}/domain/speakers';`,
          `export { readMachine } from '${meetings}/adapters/electron-machine';`,
          `export { planWork } from '${meetings}/domain/machine';`,
        ].join('\n'),
        resolveDir: root,
        loader: 'ts',
      },
      outfile: join(work, 'pipeline.cjs'),
    }),
    build({ ...shared, entryPoints: [join(root, 'evals', 'audio', 'metricas.ts')], outfile: join(work, 'metricas.cjs') }),
    ...['diarize', 'echo', 'parakeet', 'gpu-diarize', 'gpu-parakeet'].map((name) =>
      build({ ...shared, entryPoints: [join(root, `src/main/modules/meetings/adapters/${name}-worker.ts`)], outfile: join(work, `${name}-worker.js`) }),
    ),
  ]);
  // Os processos que só o --detalhe usa: um vazio (custo de abrir) e um que abre a diarização por dentro.
  writeFileSync(join(work, 'empty-worker.js'), `process.parentPort.once('message', () => process.parentPort.postMessage('ok'));\n`);
  writeFileSync(join(work, 'probe-worker.js'), PROBE_WORKER);
}

// ---------------------------------------------------------------- lado do Electron: a passada medida

async function runPipeline(config, utilityProcess) {
  const p = (await import(pathToFileURL(join(config.workerDir, 'pipeline.cjs')).href)).default;
  const { transcribeMeeting, WhisperTranscriber, ParakeetTranscriber, SherpaDiarizer, GpuTranscriber, GpuDiarizer, WebRtcEchoCanceller, FsMeetingFiles, MemoryVoiceStore, SqliteVoiceStore, NoEchoCanceller, readMachine, planWork } = p;
  const dir = join(config.projectDir, 'reunioes', config.meetingId);
  const mode = config.mode;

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

  const gpu = { enabled: () => config.gpu, broken: false, onBattery: () => false };
  const cpuTranscriber = new ParakeetTranscriber(
    new WhisperTranscriber(join(root, 'resources', 'whisper'), config.modelsDir),
    join(config.workerDir, 'parakeet-worker.js'),
    config.modelsDir,
  );
  const whisper = new GpuTranscriber(cpuTranscriber, join(config.workerDir, 'gpu-parakeet-worker.js'), config.modelsDir, gpu);
  // O modelo de --embedding já está na pasta: o tamanho dele basta para o download não começar.
  const embedding = config.embedding && { file: config.embedding, bytes: statSync(join(config.modelsDir, config.embedding)).size, sha256: '', url: '' };
  const cpuDiarizer = new SherpaDiarizer(join(config.workerDir, 'diarize-worker.js'), config.modelsDir, embedding || undefined);
  const diarizer = new GpuDiarizer(cpuDiarizer, join(config.workerDir, 'gpu-diarize-worker.js'), config.modelsDir, gpu);
  const echo = config.noEcho ? new NoEchoCanceller() : new WebRtcEchoCanceller(join(config.workerDir, 'echo-worker.js'));
  const files = new FsMeetingFiles();
  // A chave usada depois para nomear as vozes é a do projeto de origem.
  const key = p.meetingKey(config.sourceProject, config.meetingId);
  const voices = config.voices ? new SqliteVoiceStore(resolve(config.voices)) : new MemoryVoiceStore();
  let plan = null;
  const forced = config.threads ? config.threads.split('/').map(Number) : null;
  const timedDiarization = (path, options, fn) =>
    timed('diarizacao', { track: trackOf(path), audioMs: options.speech.reduce((s, w) => s + w.endMs - w.startMs, 0) }, fn);
  // Cada port medido por fora, sem mexer no adapter: o que o caso de uso chama é o que conta.
  const deps = {
    git: { commit: () => timed('montagem', { what: 'commit' }, async () => {}) },
    clock: { now: () => new Date() },
    voices: {
      clusters: () => voices.clusters(key),
      saveClusters: (_, clusters) => voices.saveClusters(key, clusters),
    },
    benchmark: { get: () => ({ model: config.model, rtf: {} }), set: () => {} },
    notify: () => {},
    denoise: () => false,
    vocabulary: async () => config.vocabulary,
    // A máquina de verdade, como no app: o plano de trabalho sai no relatório.
    machine: async () => {
      const info = await readMachine();
      plan = { info, ...planWork(info, null), ...(forced ? { transcribeThreads: forced[0], diarizeThreads: forced[1], forced: true } : {}) };
      return info;
    },
    transcriber: {
      prepare: (...a) => timed('preparo', { what: 'whisper' }, () => whisper.prepare(...a)),
      speech: (path, signal) => timed('vad', { track: trackOf(path) }, () => whisper.speech(path, signal)),
      openSession: (options, signal) => {
        const session = whisper.openSession(options, signal);
        if (!session) return undefined;
        return {
          close: session.close,
          transcribe: (path, window, speech, threads) =>
            timed('whisper', { track: window.track ?? trackOf(path), audioMs: window.endMs - window.startMs }, () =>
              session.transcribe(path, window, speech, forced ? forced[0] : threads),
            ),
        };
      },
      transcribe: (path, window, options, signal) =>
        timed('whisper', { track: window.track ?? trackOf(path), audioMs: window.endMs - window.startMs }, () =>
          whisper.transcribe(path, window, forced ? { ...options, threads: forced[0] } : options, signal),
        ),
      measure: (...a) => whisper.measure(...a),
    },
    diarizer: {
      // Os centroides guardados levam o nome do modelo.
      model: diarizer.model,
      prepare: (...a) => timed('preparo', { what: 'diarizacao' }, () => diarizer.prepare(...a)),
      openSession: (signal) => {
        const session = diarizer.openSession(signal);
        if (!session) return undefined;
        return { close: session.close, diarize: (path, options) => timedDiarization(path, options, () => session.diarize(path, options)) };
      },
      diarize: (path, options, signal) =>
        timedDiarization(path, options, () =>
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
  let checkpoint = config.checkpoint ?? { stage: 'modelo', model: config.model, windows: null, words: [] };
  // Uma rodada nova não deixa o WAV limpo no projeto. Na retomada, refaça só o eco se necessário.
  const outPath = join(dir, 'mic-sem-eco.wav');
  if (checkpoint.echo && !existsSync(outPath)) {
    const micPath = join(dir, 'mic.wav');
    const systemPath = join(dir, 'sistema.wav');
    const leak = p.detectLeak(await files.readSamples(micPath, p.LEAK_SEARCH_SAMPLES), await files.readSamples(systemPath, p.LEAK_SEARCH_SAMPLES));
    await deps.echo.cancel({ micPath, systemPath, outPath, shiftMs: p.referenceShiftMs(leak) }, () => {}, new AbortController().signal);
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
  if (config.noEcho) checkpoint.echo = false;
  const result = {
    meeting: config.meetingId,
    mode,
    model: config.model,
    // Com --gpu, true diz que a placa falhou e a CPU terminou.
    ...(config.gpu ? { gpuBroken: gpu.broken } : {}),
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
  if (config.detail) result.detail = await measureFixedCosts(config, utilityProcess, checkpoint, dir, p);
  return result;
}

export function trackOf(path) {
  return basename(path) === 'sistema.wav' ? 'sistema' : 'mic';
}

/** A CPU da máquina inteira, média de ocupação de todos os núcleos entre duas marcas. */
function cpuSampler() {
  const read = () => cpus().reduce((acc, c) => ({ busy: acc.busy + c.times.user + c.times.sys + c.times.irq, total: acc.total + c.times.user + c.times.sys + c.times.irq + c.times.idle + c.times.nice }), { busy: 0, total: 0 });
  return {
    mark: () => read(),
    since: (from) => {
      const now = read();
      const total = now.total - from.total;
      return total > 0 ? Math.round(((now.busy - from.busy) / total) * 1000) / 10 : 0;
    },
  };
}

/** Os custos fixos: abrir um utilityProcess, carregar o Whisper e a diarização por dentro. */
export async function measureFixedCosts(config, utilityProcess, checkpoint, dir, p) {
  const detail = {};
  // Abrir um utilityProcess vazio e receber a primeira mensagem.
  const t0 = performance.now();
  await new Promise((done, fail) => {
    const child = utilityProcess.fork(join(config.workerDir, 'empty-worker.js'), [], { stdio: 'ignore' });
    child.once('exit', (code) => fail(new Error(`O processo de medição saiu com código ${code}.`)));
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
  if (!window) return detail;
  if (p.WHISPER_MODELS[config.model]) {
    const { spawnSync } = await import('node:child_process');
    const clip = join(dir, 'janela.wav');
    const source = window.track === 'mic' && checkpoint.echo ? join(dir, 'mic-sem-eco.wav') : join(dir, `${window.track}.wav`);
    const pcm = readFileSync(source);
    const from = 44 + Math.floor(window.startMs) * 32;
    const data = pcm.subarray(from, from + Math.ceil(window.endMs - window.startMs) * 32);
    const header = Buffer.from(pcm.subarray(0, 44));
    header.writeUInt32LE(36 + data.length, 4);
    header.writeUInt32LE(data.length, 40);
    writeFileSync(clip, Buffer.concat([header, data]));
    const bin = join(root, 'resources', 'whisper');
    const run = spawnSync(join(bin, 'whisper-cli.exe'), ['-m', join(config.modelsDir, p.WHISPER_MODELS[config.model].file), '-f', clip, '-l', 'pt', '--vad', '-vm', join(config.modelsDir, 'ggml-silero-v6.2.0.bin'), '-ml', '1', '-sow', '-mc', '0', '-t', String(Math.max(1, Math.min(8, availableParallelism() - 1)))], { cwd: bin, encoding: 'utf8' });
    if (run.status !== 0) throw run.error ?? new Error(run.stderr);
    const timing = (name) => Number(new RegExp(`${name} time =\\s*([\\d.]+) ms`).exec(run.stderr)?.[1] ?? NaN);
    detail.whisper = { audioMs: window.endMs - window.startMs, load: timing('load'), mel: timing('mel'), encode: timing('encode'), decode: timing('decode'), batchd: timing('batchd'), prompt: timing('prompt'), total: timing('total'), system: /system_info:.*$/m.exec(run.stderr)?.[0] };
  }
  // A diarização por dentro: ler o áudio, carregar os modelos, processar, centroides.
  const track = checkpoint.speakers ? Object.keys(checkpoint.speakers)[0] : null;
  if (track) {
    const speech = checkpoint.windows.filter((w) => w.track === track).flatMap((w) => w.speech ?? [w]);
    const path = track === 'mic' && checkpoint.echo ? join(dir, 'mic-sem-eco.wav') : join(dir, `${track}.wav`);
    detail.diarization = await new Promise((done, fail) => {
      const child = utilityProcess.fork(join(config.workerDir, 'probe-worker.js'), [], { stdio: 'inherit' });
      child.once('exit', (code) => fail(new Error(`A sondagem saiu com código ${code}.`)));
      child.once('spawn', () =>
        child.postMessage({
          wavPath: path,
          packed: p.packSpans(speech),
          segmentationModel: join(config.modelsDir, 'pyannote-segmentation-3.0.onnx'),
          embeddingModel: join(config.modelsDir, config.embedding ?? 'nemo_en_titanet_small.onnx'),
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
    t = performance.now();
    const engine = new OfflineSpeakerDiarization({
      segmentation: { pyannote: { model: job.segmentationModel }, numThreads: job.threads },
      embedding: { model: job.embeddingModel, numThreads: job.threads },
      clustering: { numClusters: -1, threshold: 0.5 }, minDurationOn: 0.3, minDurationOff: 0.5,
    });
    out.loadMs = performance.now() - t;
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

// ---------------------------------------------------------------- comparação entre rodadas

function compareTranscripts({ normalizar, distancia }, a, b) {
  const out = {};
  for (const track of ['mic', 'sistema']) {
    const ref = a.segmentos.filter((s) => s.trilha === track).flatMap((s) => normalizar(s.texto));
    const hyp = b.segmentos.filter((s) => s.trilha === track).flatMap((s) => normalizar(s.texto));
    if (ref.length) out[track] = Math.round((distancia(ref, hyp) / ref.length) * 10000) / 100;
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
  console.log(`\nTranscrição por janela (${r.model}):`);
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
if (process.versions.electron) void electronMain(runPipeline);
else if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await withWorkspace(nodeMain);
