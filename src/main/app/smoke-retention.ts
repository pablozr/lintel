import { smokeUi } from './smoke-ui';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';

/** Uma reunião vencida, uma recente e uma antiga que nunca foi transcrita. */
const OLD = '2026-01-05-1000';
const UNTRANSCRIBED = '2026-01-06-1000';

/** Escolhe o prazo pela tela, confere a lista do que venceu, apaga e abre a transcrição que ficou (ADR-0032). */
export async function retentionThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  dir: string,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, text } = smokeUi(win, js, waitForInRenderer);
  const wav = (id: string) => join(dir, 'reunioes', id, 'mic.wav');

  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const recent = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}-0000`;
  meeting(dir, OLD, true);
  meeting(dir, UNTRANSCRIBED, false);
  meeting(dir, recent, true);
  // Sai da etapa e volta, para reler as reuniões.
  await js(`(async () => {
    document.querySelectorAll('.trilho .passo')[2].click();
    await (${waitForInRenderer})('.trilho .passo:nth-of-type(3)[aria-current]', 10000);
    document.querySelectorAll('.trilho .passo')[0].click();
  })()`);

  await click('[data-testid="open-retention"]');
  await js(`(${waitForInRenderer})('[data-testid="retention-days"]').then((el) => { el.value = '90'; el.dispatchEvent(new Event('change')); })`);
  report['vencidos'] = await text('[data-testid="retention-expired"]');
  checks['soAVencidaTranscrita'] = (await js<number>(`document.querySelectorAll('[data-testid="retention-expired"] li').length`)) === 1;
  checks['nadaApagadoAntes'] = [OLD, UNTRANSCRIBED, recent].every((id) => existsSync(wav(id)));
  checks['prazoNaFicha'] = readFileSync(join(dir, 'projeto.yaml'), 'utf8').includes('apagarAudioAposDias: 90');
  await shot('prazo-dialogo');
  await click('[data-testid="retention-close"]');
  report['aviso'] = await text('[data-testid="retention-notice"]');
  await shot('prazo-aviso');
  // Só fotografa a reunião com áudio: o player no alto e o menu de ações.
  if (process.env['LINTEL_SMOKE_SCREENSHOT']) {
    await click('[data-testid="open-transcript"]');
    await js(`(${waitForInRenderer})('[data-testid="transcript-play"]')`);
    await click('[data-testid="meeting-menu"]');
    await shot('reuniao-player-menu');
    await click('[data-testid="meeting-menu"]');
    await click('[data-testid="transcript-back"]');
  }

  await click('[data-testid="review-expired"]');
  await click('[data-testid="retention-delete"]');
  await js(`(async () => {
    for (let i = 0; i < 100 && document.querySelector('[data-testid="retention-expired"]'); i++) await new Promise((r) => setTimeout(r, 100));
  })()`);
  checks['apagouSoAVencida'] = !existsSync(wav(OLD)) && existsSync(wav(UNTRANSCRIBED)) && existsSync(wav(recent));
  await click('[data-testid="retention-close"]');
  checks['avisoSumiu'] = await js<boolean>(`new Promise((r) => setTimeout(r, 300)).then(() => !document.querySelector('[data-testid="retention-notice"]'))`);

  // A mais antiga transcrita é a última com o botão.
  await js(`[...document.querySelectorAll('[data-testid="open-transcript"]')].at(-1).click()`);
  report['semAudio'] = await text('.sem-audio');
  checks['transcricaoAbre'] = await js<boolean>(`document.body.innerText.includes('Texto da ${OLD}')`);
  await shot('prazo-transcricao');
}

function meeting(dir: string, id: string, transcribed: boolean): void {
  const folder = join(dir, 'reunioes', id);
  const day = `${id.slice(0, 10)}T${id.slice(11, 13)}`;
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, 'meta.yaml'),
    `id: ${id}\nmode: online\nheadphones: true\nmicLabel: Microfone\nstartedAt: ${day}:00:00\nendedAt: ${day}:01:00\ndurationSec: 60\ninterrupted: false\n`,
  );
  writeFileSync(join(folder, 'mic.wav'), Buffer.alloc(32_044));
  if (!transcribed) return;
  const segment = { inicioMs: 0, fimMs: 4_000, falante: 'sistema:0', trilha: 'sistema', texto: `Texto da ${id}`, palavras: [] };
  writeFileSync(join(folder, 'transcricao.json'), JSON.stringify({ versao: 2, modelo: 'smoke', falantes: {}, segmentos: [segment] }));
}
