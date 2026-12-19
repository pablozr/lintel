import { availableParallelism, totalmem } from 'node:os';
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
  const gpu = (await app.getGPUInfo('basic').catch(() => null)) as { gpuDevice?: GpuDevice[] } | null;
  const gpus = (gpu?.gpuDevice ?? [])
    .filter((d) => d.vendorId in VENDORS)
    .map((d) => d.deviceString || `${VENDORS[d.vendorId]} ${d.deviceId.toString(16).padStart(4, '0')}`);
  return {
    cpus: availableParallelism(),
    memoryGb: Math.round((totalmem() / 1024 ** 3) * 10) / 10,
    onBattery: powerMonitor.isOnBatteryPower(),
    gpus,
  };
}
