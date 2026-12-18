import { copyFile } from 'node:fs/promises';
import type { EchoCanceller, EchoInput } from '../ports';

/**
 * O adapter `nenhum` (ADR-0019): copia o microfone como está. Serve de base no eval e de motor
 * nos testes e no smoke, que não precisam do AEC3. `calls` guarda cada pedido.
 */
export class NoEchoCanceller implements EchoCanceller {
  readonly calls: EchoInput[] = [];

  async cancel(input: EchoInput, onProgress: (fraction: number) => void): Promise<void> {
    this.calls.push(input);
    await copyFile(input.micPath, input.outPath);
    onProgress(1);
  }
}
