import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import type { MeetingsDeps } from '../ports';
import { recoverRecordings } from './recover-recordings';

let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'lintel-clone-meet-'))));
afterEach(() => rm(dir, { recursive: true, force: true }));

// Um commit feito durante a gravação leva a ficha sem `endedAt`; o áudio fica na outra máquina.
it('não recupera como interrompida uma reunião cujo áudio não está nesta máquina', async () => {
  const meeting = join(dir, 'reunioes', '2026-01-05-1000');
  mkdirSync(meeting, { recursive: true });
  const yaml = 'id: 2026-01-05-1000\r\nmode: online\r\nstartedAt: 2026-01-05T10:00:00.000Z\r\nendedAt: null\r\n';
  writeFileSync(join(meeting, 'meta.yaml'), yaml);
  const commit = vi.fn();
  const enqueue = vi.fn();
  const deps = {
    files: new FsMeetingFiles(),
    projectDirs: () => [dir],
    recordings: new Map(),
    git: { commit },
    transcripts: { enqueue },
  } as unknown as MeetingsDeps;

  expect(await recoverRecordings(deps)).toEqual([]);
  expect(readFileSync(join(meeting, 'meta.yaml'), 'utf8')).toBe(yaml);
  expect(commit).not.toHaveBeenCalled();
  expect(enqueue).not.toHaveBeenCalled();
});
