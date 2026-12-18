// Calibra os limiares da impressão de voz (fase 3b, ADR-0015 e ADR-0019) com o conjunto de
// `evals/vozes/`: tira o centroide de cada trecho com a mesma diarização do app, compara os trechos
// do mesmo canal dois a dois e mostra como os limiares de hoje e os propostos se saem. Roda dentro do
// Electron porque a diarização é um utilityProcess.
//
// Uso: node scripts/calibrar-vozes.mjs [pasta] [opções]
//   pasta               onde ficam os trechos: <pasta>/<pessoa>/<microfone|sistema>/*.wav (padrão: evals/vozes)
//   --modelos <pasta>   onde ficam os modelos (padrão: %APPDATA%/Lintel/modelos)
//   --relatorio <md>    onde gravar o relatório (padrão: <pasta>/relatorio.md)
// Os centroides ficam só na memória: nunca vão para o relatório nem para o disco (ADR-0018).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const work = join(root, 'node_modules', '.cache', 'lintel-calibrar-vozes');
const CHANNELS = ['microfone', 'sistema'];
const RATE = 16_000;

// ---------------------------------------------------------------- lado do Node: trechos, Electron e relatório

async function nodeMain() {
  const args = process.argv.slice(2);
  const flag = (name) => {
    const i = args.indexOf(name);
    return i === -1 ? null : (args.splice(i, 2)[1] ?? null);
  };
  const modelsDir = resolve(flag('--modelos') ?? join(process.env.APPDATA ?? '', 'Lintel', 'modelos'));
  const reportFlag = flag('--relatorio');
  const dir = resolve(args.find((a) => !a.startsWith('--')) ?? join(root, 'evals', 'vozes'));
  const reportPath = resolve(reportFlag ?? join(dir, 'relatorio.md'));

  rmSync(work, { recursive: true, force: true });
  mkdirSync(join(work, 'trechos'), { recursive: true });
  try {
    const clips = collectClips(dir);
    if (!clips.length) {
      console.error(`Nenhum trecho em ${dir}. Veja evals/vozes/README.md.`);
      process.exit(1);
    }
    console.log(`${clips.length} trechos de ${new Set(clips.map((c) => c.person)).size} pessoas.`);
    await buildBundles();
    const configPath = join(work, 'config.json');
    writeFileSync(configPath, JSON.stringify({ clips, modelsDir, workerDir: work }));
    const result = await runElectron(configPath);
    const report = markdown(dir, clips, result);
    writeFileSync(reportPath, report);
    console.log(report);
    console.log(`Relatório em ${reportPath}`);
  } finally {
    // As cópias normalizadas são áudio de colegas: não ficam no cache.
    rmSync(work, { recursive: true, force: true });
  }
}

/** Os trechos da pasta, cada um copiado para 16 kHz mono de 16 bits com o cabeçalho de 44 bytes que a diarização lê. */
function collectClips(dir) {
  const clips = [];
  if (!existsSync(dir)) return clips;
  for (const person of readdirSync(dir).sort()) {
    if (!statSync(join(dir, person)).isDirectory()) continue;
    for (const channel of CHANNELS) {
      const channelDir = join(dir, person, channel);
      if (!existsSync(channelDir)) continue;
      for (const file of readdirSync(channelDir).filter((f) => f.toLowerCase().endsWith('.wav')).sort()) {
        const source = join(channelDir, file);
        const samples = readPcm16Mono(source);
        const path = join(work, 'trechos', `${clips.length}.wav`);
        writeFileSync(path, wav(samples));
        clips.push({ person, channel, take: file, path, durationMs: Math.round((samples.length / RATE) * 1000), source: relative(dir, source) });
      }
    }
  }
  return clips;
}

/** Lê um WAV PCM de 16 bits a 16 kHz, mono ou estéreo (as duas trilhas viram uma). Outro formato pede o ffmpeg. */
function readPcm16Mono(path) {
  const buf = readFileSync(path);
  const fail = (why) => {
    throw new Error(`${path}: ${why}. Converta com: ffmpeg -i entrada -ac 1 -ar 16000 -c:a pcm_s16le saida.wav`);
  };
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') fail('não é um WAV');
  let format = null;
  for (let at = 12; at + 8 <= buf.length; ) {
    const id = buf.toString('ascii', at, at + 4);
    const size = buf.readUInt32LE(at + 4);
    const body = at + 8;
    if (id === 'fmt ') {
      format = { tag: buf.readUInt16LE(body), channels: buf.readUInt16LE(body + 2), rate: buf.readUInt32LE(body + 4), bits: buf.readUInt16LE(body + 14) };
    } else if (id === 'data') {
      if (!format) fail('o bloco de dados vem antes do formato');
      if (format.tag !== 1 || format.bits !== 16) fail('só PCM de 16 bits');
      if (format.rate !== RATE) fail(`está a ${format.rate} Hz, e a diarização usa ${RATE} Hz`);
      if (format.channels > 2) fail(`tem ${format.channels} canais`);
      const data = buf.subarray(body, Math.min(buf.length, body + size));
      const frames = Math.floor(data.length / (2 * format.channels));
      const out = new Int16Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < format.channels; c++) sum += data.readInt16LE((i * format.channels + c) * 2);
        out[i] = Math.round(sum / format.channels);
      }
      return out;
    }
    at = body + size + (size % 2);
  }
  return fail('sem bloco de dados');
}

function wav(samples) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + samples.byteLength, 4);
  header.write('WAVEfmt ', 8, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(samples.byteLength, 40);
  return Buffer.concat([header, Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)]);
}

async function buildBundles() {
  const { build } = await import('esbuild');
  const meetings = './src/main/modules/meetings';
  const shared = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], packages: 'external', logLevel: 'error' };
  await Promise.all([
    build({
      ...shared,
      stdin: {
        contents: [
          `export { SherpaDiarizer } from '${meetings}/adapters/sherpa-diarizer';`,
          `export { VOICE_THRESHOLDS } from '${meetings}/domain/speakers';`,
          `export { calibrationPairs, evaluateThresholds, proposeThresholds } from '${meetings}/domain/voice-calibration';`,
        ].join('\n'),
        resolveDir: root,
        loader: 'ts',
      },
      outfile: join(work, 'calibracao.cjs'),
    }),
    build({ ...shared, entryPoints: [join(root, 'src/main/modules/meetings/adapters/diarize-worker.ts')], outfile: join(work, 'diarize-worker.js') }),
  ]);
}

function runElectron(configPath) {
  return import('electron').then(
    ({ default: electron }) =>
      new Promise((done, fail) => {
        const env = { ...process.env };
        delete env.ELECTRON_RUN_AS_NODE;
        const child = spawn(electron, [join(root, 'scripts', 'calibrar-vozes.mjs'), '--config', configPath], { env, cwd: root });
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
      }),
  );
}

/** A pasta relativa ao repositório, ou inteira quando fica fora dele. */
const shown = (dir) => (relative(root, dir).startsWith('..') ? dir : relative(root, dir) || '.');
const pct = (n, total) => (total ? `${Math.round((n / total) * 100)}%` : '–');
const num = (x) => x.toFixed(2).replace('.', ',');

function stats(scores) {
  if (!scores.length) return '–';
  const sorted = [...scores].sort((a, b) => a - b);
  return `${num(sorted[0])} · ${num(sorted[Math.floor(sorted.length / 2)])} · ${num(sorted[sorted.length - 1])}`;
}

function markdown(dir, clips, result) {
  const lines = [
    '# Calibração das vozes',
    '',
    `Gerado por \`npm run calibrar:vozes\` em ${new Date().toISOString().slice(0, 10)}, sobre \`${shown(dir)}\`.`,
    `${clips.length} trechos de ${new Set(clips.map((c) => c.person)).size} pessoas. Os centroides não saem da memória (ADR-0018).`,
    '',
    '## Notas (cosseno): mínimo · mediana · máximo',
    '',
    '| Canal | Trechos | Mesma pessoa | Pessoas diferentes |',
    '|---|---|---|---|',
  ];
  const groups = [...CHANNELS.map((c) => ({ name: c, pairs: result.pairs.filter((p) => p.channel === c) })), { name: 'os dois', pairs: result.pairs }];
  for (const g of groups) {
    const count = g.name === 'os dois' ? clips.length : clips.filter((c) => c.channel === g.name).length;
    lines.push(`| ${g.name} | ${count} | ${stats(g.pairs.filter((p) => p.same).map((p) => p.score))} | ${stats(g.pairs.filter((p) => !p.same).map((p) => p.score))} |`);
  }
  lines.push('', '## Limiares', '', '| Canal | Limiares | Mesma pessoa: preenchido / pergunta / perdido | Diferentes: pergunta à toa | **Nome errado preenchido** |', '|---|---|---|---|---|');
  for (const { channel, label, report } of result.reports) {
    const t = report.thresholds;
    lines.push(
      `| ${channel} | ${label}: ${num(t.high)} e ${num(t.doubt)} | ${pct(report.sameSure, report.samePairs)} / ${pct(report.sameAsked, report.samePairs)} / ${pct(report.sameMissed, report.samePairs)} | ${pct(report.otherAsked, report.otherPairs)} | **${report.otherSure.length}** |`,
    );
  }
  const proposed = result.reports.find((r) => r.channel === 'os dois' && r.label === 'propostos');
  lines.push('');
  const people = new Set(clips.map((c) => c.person)).size;
  if (people < 10) lines.push(`> Só ${people} pessoas: a proposta não sustenta os limiares do app. O conjunto pede de 10 a 20 (\`docs/evals/README.md\`).`, '');
  if (proposed) {
    lines.push(
      `Proposta: limiar alto **${num(proposed.report.thresholds.high)}** e dúvida **${num(proposed.report.thresholds.doubt)}** (\`VOICE_THRESHOLDS\` em \`src/main/modules/meetings/domain/speakers.ts\`).`,
      'O alto fica 0,05 acima do par de pessoas diferentes mais parecido; a dúvida deixa 95% dos pares da mesma pessoa pelo menos na pergunta.',
    );
  } else {
    lines.push('Sem pares da mesma pessoa e de pessoas diferentes ao mesmo tempo, não há proposta: cada pessoa precisa de dois trechos por canal.');
  }
  const current = result.reports.find((r) => r.channel === 'os dois' && r.label === 'de hoje');
  if (current?.report.otherSure.length) {
    lines.push('', '## Nomes errados acima do limiar alto de hoje', '');
    for (const p of current.report.otherSure.slice(0, 10)) lines.push(`- ${p.channel}: ${p.a.person}/${p.a.take} × ${p.b.person}/${p.b.take} = ${num(p.score)}`);
  }
  const closest = result.pairs.filter((p) => !p.same).sort((a, b) => b.score - a.score).slice(0, 5);
  const farthest = result.pairs.filter((p) => p.same).sort((a, b) => a.score - b.score).slice(0, 5);
  lines.push('', '## Pares para ouvir', '', 'Pessoas diferentes mais parecidas:');
  for (const p of closest) lines.push(`- ${p.channel}: ${p.a.person}/${p.a.take} × ${p.b.person}/${p.b.take} = ${num(p.score)}`);
  lines.push('', 'A mesma pessoa mais diferente de si:');
  for (const p of farthest) lines.push(`- ${p.channel}: ${p.a.person}/${p.a.take} × ${p.b.take} = ${num(p.score)}`);
  if (result.failed.length) {
    lines.push('', '## Trechos sem voz', '');
    for (const f of result.failed) lines.push(`- ${f}`);
  }
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------- lado do Electron: um centroide por trecho

async function electronMain() {
  const { app } = await import('electron');
  const config = JSON.parse(readFileSync(process.argv[process.argv.indexOf('--config') + 1], 'utf8'));
  app.on('window-all-closed', () => {});
  await app.whenReady();
  try {
    const { createRequire } = await import('node:module');
    const lib = createRequire(import.meta.url)(join(config.workerDir, 'calibracao.cjs'));
    const diarizer = new lib.SherpaDiarizer(join(config.workerDir, 'diarize-worker.js'), config.modelsDir);
    const signal = new AbortController().signal;
    await diarizer.prepare({ denoise: false }, (f) => process.stdout.write(`PROGRESSO Modelos: ${Math.round(f * 100)}%\n`), signal);
    const withVoice = [];
    const failed = [];
    for (const [i, clip] of config.clips.entries()) {
      process.stdout.write(`PROGRESSO ${i + 1}/${config.clips.length} ${clip.source}\n`);
      // Um trecho é uma pessoa só: o clustering é forçado a um falante, e o centroide é o que o app salvaria.
      const result = await diarizer.diarize(clip.path, { speech: [{ startMs: 0, endMs: clip.durationMs }], speakers: 1 }, signal);
      const centroid = result.centroids[0] ?? Object.values(result.centroids)[0];
      if (centroid) withVoice.push({ person: clip.person, channel: clip.channel, take: clip.take, centroid });
      else failed.push(clip.source);
    }
    const pairs = lib.calibrationPairs(withVoice);
    const reports = [];
    for (const channel of [...CHANNELS, 'os dois']) {
      const subset = channel === 'os dois' ? pairs : pairs.filter((p) => p.channel === channel);
      if (!subset.length) continue;
      reports.push({ channel, label: 'de hoje', report: lib.evaluateThresholds(subset, lib.VOICE_THRESHOLDS) });
      const proposed = lib.proposeThresholds(subset);
      if (proposed) reports.push({ channel, label: 'propostos', report: lib.evaluateThresholds(subset, proposed) });
    }
    process.stdout.write(`RESULTADO ${JSON.stringify({ pairs, reports, failed })}\n`);
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
}

// No Electron, o módulo principal não pode esperar o `ready` no topo: o `ready` espera o módulo terminar.
if (process.versions.electron) void electronMain();
else await nodeMain();
