import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import type { MeetingsDeps, TranscriptFile } from '../ports';
import { chooseTranscript } from './choose-transcript';
import { importTranscript } from './import-transcript';
import { listMeetings } from './list-meetings';
import { recoverRecordings } from './recover-recordings';
import { transcribeAgain } from './transcribe-again';

const VTT = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.500\n<v Ana>Bom dia.\n\n00:01:00.000 --> 00:01:05.200\n<v Bruno>Oi.\n';
const START = new Date(2026, 11, 20, 14, 30);

describe('importar transcrição', () => {
  let root: string;
  let commits: [string[], string][];
  let chosen: string | null;
  let files: FsMeetingFiles;
  let deps: MeetingsDeps;

  const transcriptFile: TranscriptFile = {
    choose: async () => {
      if (chosen === null) return null;
      const bytes = new TextEncoder().encode(chosen);
      return { name: 'reuniao.vtt', modifiedAt: START.toISOString(), bytes };
    },
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'lintel-importar-'));
    commits = [];
    chosen = VTT;
    files = new FsMeetingFiles();
    deps = {
      files,
      transcriptFile,
      pendingImports: new Map(),
      projectDir: () => root,
      git: { commit: async (_dir: string, paths: string[], message: string) => void commits.push([paths, message]) },
      transcripts: { latest: () => null },
      recordings: new Map(),
    } as unknown as MeetingsDeps;
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const dirOf = (id: string) => join(root, 'reunioes', id);

  it('cria a reunião sem áudio, com transcrição pronta, nomes e um commit só', async () => {
    expect(await chooseTranscript(deps, 'p')).toEqual({ fileName: 'reuniao.vtt', modifiedAt: START.toISOString() });
    const [meeting] = await importTranscript(deps, 'p', START.toISOString());

    expect(meeting).toMatchObject({
      id: '2026-12-20-1430',
      mode: 'online',
      durationSec: 66,
      endedAt: new Date(START.getTime() + 66_000).toISOString(),
      audio: [],
      importedFrom: 'vtt',
      transcript: { state: 'pronta' },
    });
    expect((await files.readMeta(dirOf(meeting!.id)))?.importedFrom).toBe('vtt');
    expect(await files.readText(join(dirOf(meeting!.id), 'transcricao.md'))).toContain('**Ana** `00:01`\n\nBom dia.');
    expect(await files.readText(join(dirOf(meeting!.id), 'transcricao.json'))).toContain('"sistema:1": "Bruno"');
    expect(commits).toEqual([[['reunioes/2026-12-20-1430'], 'reunioes: importa a transcrição 2026-12-20-1430']]);
  });

  it('usa outra pasta quando a hora já tem reunião', async () => {
    for (let i = 0; i < 2; i++) {
      await chooseTranscript(deps, 'p');
      await importTranscript(deps, 'p', START.toISOString());
    }
    expect((await listMeetings(deps, 'p')).map((m) => m.id).sort()).toEqual(['2026-12-20-1430', '2026-12-20-1430-2']);
  });

  it('não cria nada quando a escolha é cancelada ou o arquivo é recusado', async () => {
    chosen = null;
    expect(await chooseTranscript(deps, 'p')).toBeNull();
    chosen = 'isto não é VTT';
    await expect(chooseTranscript(deps, 'p')).rejects.toThrow(/não é um VTT/);
    await expect(importTranscript(deps, 'p', START.toISOString())).rejects.toThrow(/Escolha o arquivo/);
    expect(await files.folders(join(root, 'reunioes'))).toEqual([]);
  });

  it('recusa data inválida e mantém o arquivo escolhido', async () => {
    await chooseTranscript(deps, 'p');
    await expect(importTranscript(deps, 'p', 'ontem')).rejects.toThrow(/data e a hora/);
    await expect(importTranscript(deps, 'p', START.toISOString())).resolves.toHaveLength(1);
  });

  it('não sobra pasta quando uma gravação falha, e dá para tentar de novo', async () => {
    const writeMeta = files.writeMeta.bind(files);
    files.writeMeta = () => Promise.reject(new Error('disco cheio'));
    await chooseTranscript(deps, 'p');
    await expect(importTranscript(deps, 'p', START.toISOString())).rejects.toThrow('disco cheio');
    expect(await files.folders(join(root, 'reunioes'))).toEqual([]);
    expect(commits).toEqual([]);

    files.writeMeta = writeMeta;
    await expect(importTranscript(deps, 'p', START.toISOString())).resolves.toHaveLength(1);
  });

  it('avisa que a reunião já entrou quando só o commit falha', async () => {
    deps.git.commit = () => Promise.reject(new Error('index.lock'));
    await chooseTranscript(deps, 'p');
    await expect(importTranscript(deps, 'p', START.toISOString())).rejects.toThrow(/já está na lista.*index\.lock/);
    expect(await listMeetings(deps, 'p')).toHaveLength(1);
  });

  it('não é tratada como gravação interrompida nem transcrita de novo', async () => {
    await chooseTranscript(deps, 'p');
    const [meeting] = await importTranscript(deps, 'p', START.toISOString());
    deps.projectDirs = () => [root];
    expect(await recoverRecordings(deps)).toEqual([]);
    await expect(transcribeAgain(deps, 'p', meeting!.id)).rejects.toThrow(/áudio/);
    expect(commits).toHaveLength(1);
  });

  it('um segundo clique não cria a reunião de novo', async () => {
    await chooseTranscript(deps, 'p');
    const both = await Promise.allSettled([1, 2].map(() => importTranscript(deps, 'p', START.toISOString())));
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(commits).toHaveLength(1);
  });
});
