import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { MessageChannel } from 'node:worker_threads';
import { afterAll, describe, expect, it } from 'vitest';
import { answerLane, WorkerLane } from './worker-lane';

const folder = mkdtempSync(join(tmpdir(), 'lintel-lane-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** Uma thread de verdade, que fala o mesmo protocolo de `answerLane`. */
function laneRunning(name: string, body: string): WorkerLane {
  const file = join(folder, `${name}.cjs`);
  writeFileSync(file, `const { parentPort: port } = require('node:worker_threads');\n${body}`);
  return new WorkerLane(file, {}, name);
}

describe('WorkerLane', () => {
  it('entrega cada resposta a quem pediu, mesmo fora de ordem', async () => {
    const lane = laneRunning('invertida', `
      port.postMessage({ opened: true });
      const held = [];
      port.on('message', (m) => {
        held.push(m);
        if (held.length < 2) return;
        for (const { id, request } of held.reverse()) port.postMessage({ id, result: request * 10 });
        port.close();
      });`);
    await lane.ready;
    expect(await Promise.all([lane.ask(1), lane.ask(2)])).toEqual([10, 20]);
  });

  it('avisa que o modelo não abriu', async () => {
    const lane = laneRunning('fechada', `port.postMessage({ opened: false, error: 'sem memória' });`);
    await expect(lane.ready).rejects.toThrow('sem memória');
  });

  it('uma queda rejeita o pedido em curso e os seguintes', async () => {
    const lane = laneRunning('caida', `
      port.postMessage({ opened: true });
      port.on('message', () => { throw new Error('caiu'); });`);
    await expect(lane.ask(1)).rejects.toThrow('caiu');
    await expect(lane.ask(2)).rejects.toThrow('caiu');
  });
});

describe('answerLane', () => {
  it('responde na ordem e segue depois de um pedido com erro', async () => {
    const { port1, port2 } = new MessageChannel();
    const replies: unknown[] = [];
    port2.on('message', (reply) => replies.push(reply));
    answerLane(port1, Promise.resolve(async (request: number) => {
      if (request === 1) throw new Error('falhou');
      return request;
    }));
    port2.postMessage({ id: 1, request: 1 });
    port2.postMessage({ id: 2, request: 2 });
    while (replies.length < 3) await once(port2, 'message');
    port1.close();
    expect(replies).toEqual([{ opened: true }, { id: 1, error: 'falhou' }, { id: 2, result: 2 }]);
  });
});
