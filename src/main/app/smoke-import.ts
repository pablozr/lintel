import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nativeTheme, type BrowserWindow } from 'electron';
import { DialogTranscriptFile } from '../modules/meetings';
import { smokeUi } from './smoke-ui';

type Js = <T>(code: string) => Promise<T>;

/** O "seletor" devolve o arquivo que o passo escreveu; a leitura é a do app. */
const chosen: { path: string | null } = { path: null };
export const smokeTranscriptFile = new DialogTranscriptFile(async () => chosen.path);

// Arquivos fictícios, montados no formato de cada serviço.
const FILES = [
  {
    service: 'teams',
    date: '2026-12-20T09:00',
    content: '\ufeffWEBVTT\r\n\r\na1b2/1-0\r\n00:00:01.000 --> 00:00:04.000\r\n<v Ana Souza>Precisamos do pedido online.</v>\r\n\r\n00:01:10.000 --> 00:01:14.000\r\n<v Bruno Lima>Começamos pelo balcão.\r\n',
    lines: ['**Ana Souza** `00:01`', '**Bruno Lima** `01:10`'],
  },
  {
    service: 'zoom',
    date: '2026-12-21T10:30',
    content: 'WEBVTT\n\n1\n00:00:02.000 --> 00:00:05.000\nCélia Ramos: São quarenta encomendas por dia.\n\n2\n00:02:03.000 --> 00:02:08.000\nRenan Alves: Atenção: bolo precisa de dois dias.\n',
    lines: ['**Célia Ramos** `00:02`', '**Renan Alves** `02:03`', 'Atenção: bolo precisa de dois dias.'],
  },
  {
    service: 'meet',
    date: '2026-12-22T16:45',
    content: 'WEBVTT\nKind: captions\n\n00:03.000 --> 00:06.000\nMaria da Silva: O sinal é metade do valor.\n\n00:09.000 --> 00:11.000\nJoão Pedro: Combinado.\n',
    lines: ['**Maria da Silva** `00:03`', '**João Pedro** `00:09`'],
  },
];

/**
 * Importa pela tela um VTT de cada serviço e um arquivo recusado; confere a data, os nomes, os tempos,
 * o commit, que não há áudio nem cópia do arquivo, e que a etapa da ata fica à mão. Nenhum agente é chamado.
 */
export async function importThroughUi(
  win: BrowserWindow,
  js: Js,
  waitFor: string,
  dir: string,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, has, text } = smokeUi(win, js, waitFor);
  const source = mkdtempSync(join(tmpdir(), 'lintel-smoke-vtt-'));
  const choose = async (name: string, content: string) => {
    chosen.path = join(source, name);
    writeFileSync(chosen.path, content);
    utimesSync(chosen.path, new Date(2026, 11, 23, 8, 15), new Date(2026, 11, 23, 8, 15));
    await click('[data-testid="import-menu"]');
    await click('[data-testid="import-transcript"]');
  };
  const listed = (n: number) =>
    js<boolean>(`(async () => {
      for (let i = 0; i < 100; i++) {
        if (document.querySelectorAll('[data-testid="meeting-item"]').length === ${n}) return true;
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    })()`);
  const count = () => js<number>(`document.querySelectorAll('[data-testid="meeting-item"]').length`);

  try {
    await choose('nao-e-vtt.vtt', '1\n00:00:01,000 --> 00:00:02,000\noi\n');
    report['recusa'] = await text('[data-testid="rec-error"]');
    checks['arquivoRecusado'] = String(report['recusa']).includes('não é um VTT') && (await count()) === 0;

    let imported = 0;
    for (const file of FILES) {
      await choose(`${file.service}.vtt`, file.content);
      const suggested = await js<string>(`(${waitFor})('[data-testid="import-date"]').then((el) => el.value)`);
      if (imported === 0) checks['sugereDataDoArquivo'] = suggested === '2026-12-23T08:15';
      await js(`(${waitFor})('[data-testid="import-date"]').then((el) => {
        el.value = ${JSON.stringify(file.date)};
        el.dispatchEvent(new Event('input'));
      })`);
      if (imported === 0) await shot('importar-dialogo');
      await click('[data-testid="import-confirm"]');
      checks[`${file.service}NaLista`] = await listed(++imported);

      const folder = join(dir, 'reunioes', file.date.replace('T', '-').replace(':', ''));
      const markdown = readFileSync(join(folder, 'transcricao.md'), 'utf8');
      checks[`${file.service}NomesETempos`] = file.lines.every((line) => markdown.includes(line));
      checks[`${file.service}SemAudioNemCopia`] =
        readdirSync(folder).sort().join() === 'meta.yaml,transcricao.json,transcricao.md';
    }

    checks['seloImportada'] = (await text('[data-testid="meeting-item"]')).includes('Transcrição importada');
    checks['semAcoesDeAudio'] = await js<boolean>(
      `!document.querySelector('[data-testid="transcribe"], [data-testid="delete-audio"], [data-testid="meeting-item"] .selo + .selo')`,
    );
    report['commits'] = execFileSync('git', ['log', '--format=%s', '--', 'reunioes'], { cwd: dir, encoding: 'utf8' }).trim().split('\n');
    // O outro commit é o da criação do projeto.
    checks['umCommitPorImportacao'] = (report['commits'] as string[]).filter((s) => s.startsWith('reunioes: importa')).length === 3;

    await shot('importar-lista');
    const theme = nativeTheme.themeSource;
    nativeTheme.themeSource = 'dark';
    await shot('importar-lista-escuro');
    nativeTheme.themeSource = theme;

    // A mais antiga é a do Teams, a última da lista.
    await js(`[...document.querySelectorAll('[data-testid="open-transcript"]')].at(-1).click()`);
    report['semAudio'] = await text('.sem-audio');
    checks['semPlayer'] = String(report['semAudio']).startsWith('Transcrição importada');
    checks['falasNaTela'] = await js<boolean>(
      `['Ana Souza', 'Bruno Lima', '01:10', 'Começamos pelo balcão.'].every((t) => document.body.innerText.includes(t))`,
    );
    await shot('importar-transcricao');

    await js(`document.querySelectorAll('.trilho .passo')[1].click()`);
    checks['ataDisponivel'] =
      (await has('.trilho .passo:nth-of-type(2)[aria-current="step"]')) && (await has('[data-testid="chat-send"]'));
    await shot('importar-ata');
  } finally {
    rmSync(source, { recursive: true, force: true });
  }
}
