// Sintetiza um lote de falas com o motor de voz do cache. Roda em processo próprio porque o app usa
// outra versão do sherpa-onnx, e as duas DLLs de mesmo nome não convivem no mesmo processo.
// Uso: node tts-worker.cjs <pasta-do-motor> <pedidos.json>
/* global process, Buffer */
const { readFileSync, writeFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { join } = require('node:path');

const [motorDir, jobsPath] = process.argv.slice(2);
const { OfflineTts } = createRequire(join(motorDir, 'package.json'))('sherpa-onnx-node');
const motores = new Map();

for (const job of JSON.parse(readFileSync(jobsPath, 'utf8'))) {
  let motor = motores.get(job.modelo);
  if (!motor) {
    // Sem os dois ruídos o VITS fala sempre igual: a cena se repete.
    motor = new OfflineTts({ model: { vits: { model: job.modelo, tokens: job.tokens, dataDir: job.dataDir, noiseScale: 0, noiseScaleW: 0 }, numThreads: 4 } });
    motores.set(job.modelo, motor);
  }
  const audio = motor.generate({ text: job.texto, sid: 0, speed: 1, enableExternalBuffer: false });
  const pcm = Buffer.alloc(audio.samples.length * 4);
  for (let i = 0; i < audio.samples.length; i++) pcm.writeFloatLE(audio.samples[i], i * 4);
  writeFileSync(job.saida, pcm);
  writeFileSync(`${job.saida}.taxa`, String(audio.sampleRate));
}
