import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitRepo } from '../../../platform/git';
import { FakeDiarizer } from '../adapters/fake-diarizer';
import { FakeLiveTranscriber } from '../adapters/fake-live-transcriber';
import { FakeTranscriber } from '../adapters/fake-transcriber';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { GitMeetingCommits } from '../adapters/git-meeting-commits';
import type { MeetingsDeps } from '../ports';
import { addExampleMeeting } from './add-example-meeting';
import { downloadVoiceModels } from './download-voice-models';
import { listMeetings } from './list-meetings';
import { readVoiceModels } from './read-voice-models';

let root: string;
let commits: string[];
let transcriber: FakeTranscriber;
let live: FakeLiveTranscriber;
let deps: MeetingsDeps;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lintel-primeiros-passos-'));
  commits = [];
  transcriber = new FakeTranscriber({ missingBytes: 100, downloadSteps: 4 });
  live = new FakeLiveTranscriber({ missingBytes: 50 });
  // Só o que estes casos de uso tocam.
  deps = {
    files: new FsMeetingFiles(),
    git: { commit: async (_dir: string, paths: readonly string[], message: string) => void commits.push(`${paths.join()} ${message}`), retry: async () => false },
    projectDir: () => root,
    transcripts: { latest: () => null },
    transcriber,
    live,
    diarizer: new FakeDiarizer(),
    denoise: () => false,
    modelDownload: { current: null },
  } as unknown as MeetingsDeps;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('modelos de voz', () => {
  it('baixa os da passada final e os do ao vivo, um download por vez', async () => {
    expect(await readVoiceModels(deps)).toMatchObject({ state: 'faltam', missingBytes: 250 });
    const [first] = await Promise.all([downloadVoiceModels(deps), downloadVoiceModels(deps)]);
    expect(first.state).toBe('baixando');
    await vi.waitFor(async () => expect((await readVoiceModels(deps)).state).toBe('prontos'));
    expect(transcriber.prepared).toEqual(['parakeet', 'small']);
    await vi.waitFor(() => expect(live.prepared).toBe(1));
  });

  it('sem o motor ao vivo, que é opcional, os modelos ficam prontos do mesmo jeito', async () => {
    vi.spyOn(live, 'prepare').mockRejectedValueOnce(new Error('sem rede'));
    await downloadVoiceModels(deps);
    await vi.waitFor(async () => expect(await readVoiceModels(deps)).toMatchObject({ state: 'prontos', error: null }));
    expect(transcriber.prepared).toEqual(['parakeet', 'small']);
    expect(await live.missing()).toBe(50);
  });

  it('ficam prontos com o motor ao vivo ainda baixando, e pedir de novo não abre outro download', async () => {
    const prepare = vi.spyOn(live, 'prepare').mockReturnValue(new Promise(() => undefined));
    await downloadVoiceModels(deps);
    await vi.waitFor(() => expect(prepare).toHaveBeenCalled());
    expect(await downloadVoiceModels(deps)).toEqual({ state: 'prontos', missingBytes: 0, progress: 1, error: null });
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('uma falha aparece com o motivo, e pedir de novo recomeça', async () => {
    const prepare = vi.spyOn(transcriber, 'prepare').mockRejectedValueOnce(new Error('A conexão caiu.'));
    await downloadVoiceModels(deps);
    await vi.waitFor(async () => expect(await readVoiceModels(deps)).toMatchObject({ state: 'falhou', error: 'A conexão caiu.' }));
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    prepare.mockRejectedValueOnce(new Error('ENOSPC: no space left on device, write'));
    await downloadVoiceModels(deps);
    await vi.waitFor(async () => expect((await readVoiceModels(deps)).error).toMatch(/^O disco está cheio/));
    prepare.mockRestore();
    await downloadVoiceModels(deps);
    await vi.waitFor(async () => expect(await readVoiceModels(deps)).toMatchObject({ state: 'prontos', error: null }));
  });
});

it('a reunião de exemplo entra transcrita e com um commit; pedir de novo não muda nada', async () => {
  const [meeting] = await addExampleMeeting(deps, 'p');
  expect(meeting).toMatchObject({ example: true, audio: [], transcript: { state: 'pronta' } });
  const dir = join(root, 'reunioes', meeting!.id);
  const markdown = readFileSync(join(dir, 'transcricao.md'), 'utf8');
  expect(markdown).toContain('**Célia**');
  expect(markdown).toContain('**Você**');
  expect(existsSync(join(dir, 'notas.md'))).toBe(true);
  expect(await addExampleMeeting(deps, 'p')).toHaveLength(1);
  expect(commits).toEqual([`reunioes/${meeting!.id} reunioes: traz a reunião de exemplo ${meeting!.id}`]);
});

it('se só o commit da reunião de exemplo falha, diz que ela foi salva, e pedir de novo faz o commit', async () => {
  const repo = new GitRepo(root);
  await repo.init({ anonymous: true });
  deps.git = new GitMeetingCommits({ check: async () => undefined });
  const lock = join(root, '.git/index.lock');
  writeFileSync(lock, '');
  await expect(addExampleMeeting(deps, 'p')).rejects.toThrow(/^A mudança foi salva, mas falta registrá-la/);
  await expect(addExampleMeeting(deps, 'p')).rejects.toThrow(/^A mudança foi salva, mas falta registrá-la/);
  rmSync(lock);
  const [meeting] = await addExampleMeeting(deps, 'p');
  expect(await repo.changes()).toEqual([]);
  // Registrada, pedir de novo não leva o que a pessoa fez nela.
  writeFileSync(join(root, 'reunioes', meeting!.id, 'notas.md'), 'da pessoa');
  await addExampleMeeting(deps, 'p');
  expect(await repo.changes()).toHaveLength(1);
});

it.each(['notas.md', 'transcricao.json', 'transcricao.md'])('se a reunião de exemplo para em %s, ela não aparece pela metade, e pedir de novo a completa', async (file) => {
  const write = deps.files.writeText.bind(deps.files);
  const spy = vi.spyOn(deps.files, 'writeText').mockImplementation(async (path, text) => {
    if (path.endsWith(file)) throw new Error('ENOSPC: no space left on device, write');
    return write(path, text);
  });
  await expect(addExampleMeeting(deps, 'p')).rejects.toThrow('ENOSPC');
  expect(await listMeetings(deps, 'p')).toEqual([]);
  spy.mockRestore();
  const [meeting] = await addExampleMeeting(deps, 'p');
  expect(readdirSync(join(root, 'reunioes', meeting!.id)).sort()).toEqual(['meta.yaml', 'notas.md', 'transcricao.json', 'transcricao.md']);
  expect(commits).toHaveLength(1);
});
