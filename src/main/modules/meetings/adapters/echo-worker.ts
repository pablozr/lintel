// Processo do cancelamento de eco (utilityProcess, ADR-0019). O AEC3 é síncrono: aqui ele não
// trava o main. Recebe um job, manda o progresso e o fim, e o main encerra o processo.
import type { EchoInput } from '../ports';
import { cancelEchoFile } from './webrtc-echo';

process.parentPort.once('message', ({ data }: { data: EchoInput }) => {
  cancelEchoFile(data, (fraction) => process.parentPort.postMessage({ progress: fraction }))
    .then(() => process.parentPort.postMessage({ done: true }))
    .catch((error: unknown) => process.parentPort.postMessage({ error: error instanceof Error ? error.message : String(error) }));
});
