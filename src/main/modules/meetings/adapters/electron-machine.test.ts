import { setImmediate } from 'node:timers/promises';
import { beforeEach, expect, it, vi } from 'vitest';

const { execFile, getGPUInfo, isOnBatteryPower } = vi.hoisted(() => ({
  execFile: vi.fn(),
  getGPUInfo: vi.fn(),
  isOnBatteryPower: vi.fn(),
}));
vi.mock('node:child_process', () => ({ execFile }));
vi.mock('node:os', () => ({ availableParallelism: () => 8, totalmem: () => 16 * 1024 ** 3 }));
vi.mock('electron', () => ({ app: { getGPUInfo }, powerMonitor: { isOnBatteryPower } }));

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  getGPUInfo.mockResolvedValue({});
  isOnBatteryPower.mockReturnValue(false);
});

it('compartilha a consulta em andamento e atualiza bateria e GPU a cada passada', async () => {
  const { prewarmPhysicalCores, readMachine } = await import('./electron-machine');
  expect(execFile).not.toHaveBeenCalled();
  prewarmPhysicalCores();
  expect(execFile).not.toHaveBeenCalled();
  await setImmediate();
  expect(execFile).toHaveBeenCalledOnce();
  expect(getGPUInfo).not.toHaveBeenCalled();
  expect(isOnBatteryPower).not.toHaveBeenCalled();

  const first = readMachine();
  await setImmediate();
  execFile.mock.calls[0]![3](null, { stdout: '6\r\n' });
  expect(await first).toMatchObject({ cores: 6, onBattery: false, gpus: [] });
  prewarmPhysicalCores();
  isOnBatteryPower.mockReturnValue(true);
  getGPUInfo.mockResolvedValue({ gpuDevice: [{ vendorId: 0x8086, deviceString: 'Intel' }] });
  expect(await readMachine()).toMatchObject({ cores: 6, onBattery: true, gpus: ['Intel'] });
  expect(execFile).toHaveBeenCalledOnce();
});

it('se o WMI falhar durante a gravação, usa metade dos lógicos pelo resto da sessão', async () => {
  const { prewarmPhysicalCores, readMachine } = await import('./electron-machine');
  prewarmPhysicalCores();
  await setImmediate();
  execFile.mock.calls[0]![3](new Error('WMI'));
  expect((await readMachine()).cores).toBe(4);
  expect((await readMachine()).cores).toBe(4);
  expect(execFile).toHaveBeenCalledOnce();
});
