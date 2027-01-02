import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseMarkdown } from '../../../../shared/markdown';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { meetingKey } from '../domain/speakers';
import type { MeetingsDeps, TranscriptFile } from '../ports';
import { chooseTranscript } from './choose-transcript';
import { importTranscript } from './import-transcript';
import { listMeetings } from './list-meetings';
import { nameSpeakers } from './name-speakers';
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
      git: { commit: async (_dir: string, paths: string[], message: string) => void commits.push([paths, message]), retry: async () => false },
      transcripts: { latest: () => null },
      recordings: new Map(),
      voices: new MemoryVoiceStore(),
      clock: { now: () => START },
    } as unknown as MeetingsDeps;
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const dirOf = (id: string) => join(root, 'reunioes', id);

  it('cria a reunião sem áudio, com transcrição pronta, nomes e um commit só', async () => {
    expect(await chooseTranscript(deps, 'p')).toEqual({ fileName: 'reuniao.vtt', modifiedAt: START.toISOString() });
    const { meetings: [meeting] } = await importTranscript(deps, 'p', START.toISOString());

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
    await expect(importTranscript(deps, 'p', START.toISOString())).resolves.toMatchObject({ meetings: [{}], warning: null });
  });

  it('não sobra pasta quando uma gravação falha, e dá para tentar de novo', async () => {
    const writeMeta = files.writeMeta.bind(files);
    files.writeMeta = () => Promise.reject(new Error('disco cheio'));
    await chooseTranscript(deps, 'p');
    await expect(importTranscript(deps, 'p', START.toISOString())).rejects.toThrow('disco cheio');
    expect(await files.folders(join(root, 'reunioes'))).toEqual([]);
    expect(commits).toEqual([]);

    files.writeMeta = writeMeta;
    await expect(importTranscript(deps, 'p', START.toISOString())).resolves.toMatchObject({ meetings: [{}], warning: null });
  });

  it('não cria a reunião quando o banco de vozes falha, e tentar de novo não duplica', async () => {
    const saveClusters = deps.voices.saveClusters.bind(deps.voices);
    deps.voices.saveClusters = () => {
      throw new Error('database is locked');
    };
    await chooseTranscript(deps, 'p');
    await expect(importTranscript(deps, 'p', START.toISOString())).rejects.toThrow('database is locked');
    expect(await files.folders(join(root, 'reunioes'))).toEqual([]);

    deps.voices.saveClusters = saveClusters;
    const { meetings } = await importTranscript(deps, 'p', START.toISOString());
    expect(meetings).toHaveLength(1);
  });

  it('avisa que a reunião já entrou quando só o commit falha', async () => {
    deps.git.commit = () => Promise.reject(new Error('index.lock'));
    await chooseTranscript(deps, 'p');
    const { meetings, warning } = await importTranscript(deps, 'p', START.toISOString());
    expect(meetings).toHaveLength(1);
    expect(warning).toMatch(/já está na lista.*index\.lock/);
  });

  it('o aviso do commit não mostra o texto cru do git', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    deps.git.commit = () => Promise.reject(new Error("fatal: bad object in 'C:/fora/.git'"));
    await chooseTranscript(deps, 'p');
    const { warning } = await importTranscript(deps, 'p', START.toISOString());
    expect(warning).toMatch(/Não importe de novo\. O git recusou o registro/);
    expect(warning).not.toMatch(/fatal|C:/);
  });

  it('não vira erro quando a lista falha depois de a reunião entrar', async () => {
    await chooseTranscript(deps, 'p');
    const folders = files.folders.bind(files);
    let calls = 0;
    // A primeira leitura escolhe a pasta; a segunda já é a da lista.
    files.folders = (dir) => (calls++ ? Promise.reject(new Error('pasta presa')) : folders(dir));
    const { meetings, warning } = await importTranscript(deps, 'p', START.toISOString());
    expect(meetings).toEqual([]);
    expect(warning).toMatch(/foi importada/);
    expect(commits).toHaveLength(1);
  });

  it('não é tratada como gravação interrompida nem transcrita de novo', async () => {
    await chooseTranscript(deps, 'p');
    const { meetings: [meeting] } = await importTranscript(deps, 'p', START.toISOString());
    deps.projectDirs = () => [root];
    expect(await recoverRecordings(deps)).toEqual([]);
    await expect(transcribeAgain(deps, 'p', meeting!.id)).rejects.toThrow(/áudio/);
    expect(commits).toHaveLength(1);
  });

  it('não herda o estado do job de uma gravação antiga com o mesmo id', async () => {
    deps.transcripts.latest = () => ({ state: 'falhou', progress: 0, error: 'antigo', checkpoint: null }) as never;
    await chooseTranscript(deps, 'p');
    const { meetings } = await importTranscript(deps, 'p', START.toISOString());
    expect(meetings[0]!.transcript).toEqual({ state: 'pronta', progress: 1, error: null });
  });

  it('renomear não salva a voz de uma gravação antiga com o mesmo id', async () => {
    const speaker = 'sistema:0';
    deps.voices.saveClusters(meetingKey(root, '2026-12-20-1430'), [{ speaker, channel: 'sistema', model: 'm', centroid: [1, 0] }]);
    await chooseTranscript(deps, 'p');
    const { meetings: [meeting] } = await importTranscript(deps, 'p', START.toISOString());
    const { speakers } = await nameSpeakers(deps, { projectId: 'p', meetingId: meeting!.id, names: { [speaker]: 'Ana Souza' } });
    expect(speakers.map((s) => s.name)).toContain('Ana Souza');
    expect(deps.voices.voices()).toEqual([]);
  });

  it('nome e fala do arquivo são texto no transcricao.md, e o app os lê como vieram', async () => {
    const said = [
      '# título',
      '<img src=https://x.test/p.png onerror=alert(1)> ![a](https://x.test/q.png)',
      '\\<img src=x>',
      '```',
      '<script>alert(1)</script>',
      'https://x.test/<img src=https://y.test/p.png>',
      'use `a[0]` e `<b>`',
      '---',
      '- # item',
      '1. passo',
      '&lt;b&gt; R&D',
    ];
    const cues = said.map((text, i) => {
      const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
      return `00:${i}:00.000 --> 00:${i}:01.000\n<v ${i % 2 ? 'Ana www.x.test&lt;b&gt;' : 'Bruno'}>${escaped}`;
    });
    chosen = ['WEBVTT', ...cues, '00:59:00.000 --> 00:59:01.000\n<v Carla><<b>script>oi'].join('\n\n');
    await chooseTranscript(deps, 'p');
    const { meetings: [meeting] } = await importTranscript(deps, 'p', START.toISOString());
    const markdown = (await files.readText(join(dirOf(meeting!.id), 'transcricao.md')))!;

    // Nenhum `<` cru: nem com barra, que uma URL colada antes engole. Nenhum `[` sem barra, e nenhum bloco além do título.
    expect(markdown).not.toContain('<');
    expect(markdown.match(/(?<!\\)(?:\\\\)*\[/g)).toBeNull();
    expect(markdown.split('\n').slice(1).filter((line) => /^(#|>|```|---|- |\d+\. )/.test(line))).toEqual([]);

    const blocks = parseMarkdown(markdown).slice(1);
    expect(blocks.every((b) => b.kind === 'paragraph')).toBe(true);
    const shown = blocks.map((b) => (b.kind === 'paragraph' ? b.inline.map((part) => part.text).join('') : ''));
    expect(shown.filter((_, i) => i % 2)).toEqual([...said, '<script>oi']);
    expect(shown[2]).toBe('Ana www.x.test<b> 01:00');
  });

  it('um segundo clique não cria a reunião de novo', async () => {
    await chooseTranscript(deps, 'p');
    const both = await Promise.allSettled([1, 2].map(() => importTranscript(deps, 'p', START.toISOString())));
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(commits).toHaveLength(1);
  });
});
