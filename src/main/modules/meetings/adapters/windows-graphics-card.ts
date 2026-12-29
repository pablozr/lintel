import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { CardInfo } from '../domain/graphics-card';
import type { GraphicsCard } from '../ports';
import { VOICE_BATCHES } from './gpu-batches';
import type { GpuDiarizeJob } from './gpu-diarize-worker';
import { prepareVoices } from './gpu-diarizer';
import type { GpuState } from './gpu-run';
import type { GpuTranscriber } from './gpu-transcriber';
import { runJobWorker } from './job-worker';
import { EMBEDDING } from './sherpa-diarizer';

/** Onde o Windows guarda os drivers de vídeo. A memória está aqui em 64 bits; o WMI para de contar em 4 GB. */
const DISPLAY_DRIVERS = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}';
/** O lote do meio, o mais comum nas reuniões. */
const TEST_BATCH = VOICE_BATCHES[1];
/** Abrir o modelo leva 4 s numa RTX 3060. Uma placa que passe disto não serve. */
const TEST_TIMEOUT_MS = 30_000;

/** A placa de vídeo desta máquina: quanta memória tem, se acerta a conta e se a opção está ligada (ADR-0039). */
export class WindowsGraphicsCard implements GraphicsCard {
  approved: Promise<CardInfo | null> | null = null;

  constructor(
    private readonly workerPath: string,
    private readonly modelsDir: string,
    private readonly state: GpuState,
    private readonly transcriber: Pick<GpuTranscriber, 'missingOnCard'>,
    private readonly saveEnabled: () => void,
  ) {}

  enabled(): boolean {
    return this.state.enabled();
  }

  enable(): void {
    this.state.broken = false;
    this.state.failure = undefined;
    this.saveEnabled();
  }

  failure(): string | null {
    return this.state.broken ? (this.state.failure ?? 'A placa de vídeo falhou.') : null;
  }

  missingBytes(): Promise<number> {
    return this.transcriber.missingOnCard();
  }

  async list(): Promise<CardInfo[]> {
    const [memory, names] = await Promise.all([registryValues('HardwareInformation.qwMemorySize'), registryValues('DriverDesc')]);
    return [...memory].map(([driver, bytes]) => ({ name: names.get(driver) ?? 'Placa de vídeo', memoryGb: Number(bytes) / 1024 ** 3 }));
  }

  /** Num processo à parte, como na reunião: um driver com defeito derruba só ele. */
  async test(): Promise<number> {
    const voices = await prepareVoices(this.modelsDir, TEST_BATCH);
    return runJobWorker<GpuDiarizeJob, number>(
      this.workerPath,
      { name: 'O teste da placa', service: 'teste da placa de vídeo', attempts: 1 },
      { kind: 'testar', voices, batch: TEST_BATCH, originalVoices: join(this.modelsDir, EMBEDDING.file) },
      AbortSignal.timeout(TEST_TIMEOUT_MS),
    );
  }
}

/** Um valor de cada driver, pela chave dele no registro. O `reg` responde em 0,2 s; o PowerShell leva 2 s. */
async function registryValues(name: string): Promise<Map<string, string>> {
  const { stdout } = await promisify(execFile)('reg.exe', ['query', DISPLAY_DRIVERS, '/s', '/v', name], { windowsHide: true, timeout: 10_000 });
  return parseRegistry(stdout, name);
}

/** Cada chave vem numa linha e o valor, com recuo, na seguinte: `nome    TIPO    valor`. */
export function parseRegistry(output: string, name: string): Map<string, string> {
  const values = new Map<string, string>();
  let key = '';
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('HKEY_')) key = line.trim();
    const [, value] = line.split(/\s+REG_\w+\s+/);
    if (key && value && line.trim().startsWith(name)) values.set(key, value.trim());
  }
  return values;
}
