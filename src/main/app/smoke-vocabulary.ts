import { smokeUi } from './smoke-ui';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';

/** Escreve os termos pela tela, vê um erro, traz os do glossário dos requisitos, reabre e tira todos (ADR-0035). */
export async function vocabularyThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  dir: string,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, dialog } = smokeUi(win, js, waitForInRenderer);
  const { open, type, save } = dialog('vocabulary', 'terms');
  const value = () => js<string>(`document.querySelector('[data-testid="vocabulary-terms"]').value`);
  const sheet = () => readFileSync(join(dir, 'projeto.yaml'), 'utf8');
  const glossaryButton = () => js<boolean>(`document.querySelector('[data-testid="vocabulary-glossary"]') !== null`);

  await open();
  checks['semGlossarioSemBotao'] = !(await glossaryButton());
  await type('CI/CD');
  report['erroTermo'] = await save();
  checks['recusaBarra'] = String(report['erroTermo']).includes('barra');
  await shot('vocabulario-erro');
  await type('Protheus\n\nNF-e');
  checks['salvou'] = (await save()) === null && sheet().includes('Protheus') && sheet().includes('NF-e');

  mkdirSync(join(dir, 'requisitos'), { recursive: true });
  writeFileSync(join(dir, 'requisitos', 'requisitos.yaml'), 'projeto: Teste\nglossario:\n  - {termo: protheus, definicao: O ERP}\n  - {termo: CNAB, definicao: Arquivo do banco}\n');
  await open();
  checks['reabreComALista'] = (await value()) === 'Protheus\nNF-e';
  await shot('vocabulario-glossario');
  await click('[data-testid="vocabulary-glossary"]');
  checks['trouxeSoOQueFalta'] = (await value()) === 'Protheus\nNF-e\nCNAB';
  await shot('vocabulario-lista');
  checks['salvouGlossario'] = (await save()) === null && sheet().includes('CNAB');

  await open();
  await type('');
  checks['tirou'] = (await save()) === null && !sheet().includes('vocabulario');
}
