import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserWindow } from 'electron';
import type { Services } from './container';

/**
 * Copia o projeto e as vozes pela tela, some com os originais, restaura pela tela e compara cada
 * arquivo por hash. `pick` diz o que o seletor de pastas devolve na próxima vez.
 */
export async function backupThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  services: Services,
  projectDir: string,
  pick: (dir: string) => void,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const shot = async (name: string) => {
    if (!shots) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
    writeFileSync(join(shots, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const click = (selector: string) => js(`(${waitForInRenderer})('${selector}').then((el) => { el.click(); return true; })`);
  const text = (selector: string) => js<string>(`(${waitForInRenderer})('${selector}').then((el) => el.innerText)`);

  const base = dirname(dirname(projectDir));
  const target = join(base, 'copias');
  mkdirSync(target);
  // O áudio fica fora do git: é ele que o push não salva.
  mkdirSync(join(projectDir, 'reunioes', '2026-01-05-1000', 'audio'), { recursive: true });
  writeFileSync(join(projectDir, 'reunioes', '2026-01-05-1000', 'audio', 'microfone.wav'), Buffer.alloc(3_000_000, 7));
  const before = hashes(projectDir);

  pick(target);
  await click('[aria-label="Mais ações"]');
  await click('[data-testid="open-backup"]');
  await shot('copia-dialogo');
  await click('[data-testid="backup-start"]');
  report['copia'] = await text('[data-testid="backup-done"]');
  await shot('copia-pronta');
  await click('[data-testid="backup-close"]');
  const [folder] = readdirSync(target);
  checks['ficha'] = !!folder && existsSync(join(target, folder, 'copia.json'));

  // "Outra máquina": a pasta do projeto não está mais aqui.
  renameSync(projectDir, `${join(base, 'original')}`);
  pick(join(target, folder ?? ''));
  await click('[data-testid="open-settings"]');
  await click('[data-testid="restore-backup"]');
  await js(`(${waitForInRenderer})('[data-testid="stage-version"]').then(() => true)`);
  const after = hashes(projectDir);
  report['arquivos'] = Object.keys(before).length;
  checks['audioVoltou'] = Object.keys(after).some((path) => path.endsWith('microfone.wav'));
  checks['mesmoHash'] = JSON.stringify(before) === JSON.stringify(after);

  const voices = services.meetings.voices;
  voices.saveVoice({ name: 'Ana', channel: 'sistema', model: 'm1', centroid: [0.5, -0.5], meetings: 2, updatedAt: '2026-01-05T10:00:00.000Z' });
  await js(`(async () => { document.querySelector('[data-testid="open-settings"]').click(); })()`);
  const fill = () =>
    js(`(${waitForInRenderer})('[data-testid="voices-password"]').then((el) => { el.value = 'senha do smoke'; el.dispatchEvent(new Event('input')); return new Promise((r) => setTimeout(r, 200)); })`);
  await fill();
  await click('[data-testid="save-voices"]');
  report['vozesSalvas'] = await text('[data-testid="voices-note"]');
  const [voice] = voices.voices();
  if (voice) voices.deleteVoice(voice.id);
  await fill();
  await click('[data-testid="restore-voices"]');
  report['vozesRestauradas'] = await text('[data-testid="voices-note"]');
  checks['vozes'] = voices.voices()[0]?.name === 'Ana';
  await js(`document.querySelector('#senha-vozes').scrollIntoView({ block: 'center' })`);
  await shot('copia-ajustes');
}

function hashes(dir: string): Record<string, string> {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  const entries = files.map((f) => {
    const path = join(f.parentPath, f.name);
    return [path.slice(dir.length), createHash('sha256').update(readFileSync(path)).digest('hex')] as const;
  });
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : 1)));
}
