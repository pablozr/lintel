import { execFile } from 'node:child_process';
import { availableParallelism, totalmem } from 'node:os';
import { promisify } from 'node:util';
import { app, powerMonitor } from 'electron';
import type { MachineInfo } from '../domain/machine';

const VENDORS: Record<number, string> = { 0x10de: 'NVIDIA', 0x1002: 'AMD', 0x8086: 'Intel' };

interface GpuDevice {
  vendorId: number;
  deviceId: number;
  deviceString?: string;
}

/**
 * Núcleos, memória e bateria pelo Node e pelo Electron. As placas de vídeo vêm do Chromium, sem
 * abrir nenhum driver: por enquanto só ficam registradas (ADR-0027).
 */
export async function readMachine(): Promise<MachineInfo> {
  const cpus = availableParallelism();
  const gpu = (await app.getGPUInfo('basic').catch(() => null)) as { gpuDevice?: GpuDevice[] } | null;
  const gpus = (gpu?.gpuDevice ?? [])
    .filter((d) => d.vendorId in VENDORS)
    .map((d) => d.deviceString || `${VENDORS[d.vendorId]} ${d.deviceId.toString(16).padStart(4, '0')}`);
  return {
    cpus,
    cores: await physicalCores(cpus),
    memoryGb: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
    onBattery: powerMonitor.isOnBatteryPower(),
    gpus,
  };
}

let cores: Promise<number> | null = null;

/** Devolve o controle à gravação antes de abrir o PowerShell. A passada final usa a mesma consulta. */
export function prewarmPhysicalCores(): void {
  if (!cores) setImmediate(() => void physicalCores(availableParallelism()));
}

/**
 * Os núcleos físicos pelo WMI do Windows, uma vez por sessão: o PowerShell leva perto de 2 s para
 * abrir. Se falhar, supõe SMT, que é o comum em notebook, e conta metade dos lógicos.
 */
function physicalCores(cpus: number): Promise<number> {
  cores ??= promisify(execFile)(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_Processor | Measure-Object NumberOfCores -Sum).Sum'],
    { windowsHide: true, timeout: 15_000 },
  )
    .then(({ stdout }) => Number.parseInt(stdout.trim(), 10))
    .then((n) => (n >= 1 && n <= cpus ? n : Math.max(1, Math.round(cpus / 2))))
    .catch(() => Math.max(1, Math.round(cpus / 2)));
  return cores;
}
