import { expect, it, vi } from 'vitest';
import { artifactsChannels } from '../../../shared/contracts';
import { registerArtifactsIpc } from './artifacts.ipc';
import type { ArtifactsDeps } from './ports';

it('cobertura, pauta, arquitetura e roadmap abrem sem consultar as versões no git', async () => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const stage = vi.fn();
  const read = vi.fn(async () => null);
  const deps = {
    stages: { stage, dir: async (id: string) => `C:/${id}` },
    files: { read, list: async () => [], meetingSegments: async () => new Map() },
    agentActive: () => false,
  } as unknown as ArtifactsDeps;
  registerArtifactsIpc({ handle: (channel, listener) => void handlers.set(channel, listener) }, deps);
  for (const channel of ['coverage', 'agenda', 'architecture', 'roadmap'] as const) {
    read.mockClear();
    await handlers.get(artifactsChannels[channel])!(null, 'p1');
    expect(read, channel).toHaveBeenCalledWith('C:/p1', expect.any(String));
  }
  expect(stage).not.toHaveBeenCalled();
});
