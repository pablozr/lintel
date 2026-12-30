/// <reference lib="dom" />
import '@angular/compiler';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import { LINTEL_API } from '../core/api';
import { Confirm } from '../core/confirm';
import { PdfTemplateDialog } from './pdf-template-dialog';

// Aciona o comando sem montar a janela.
vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn() }));

it('voltar ao padrão vale para o projeto da pergunta, mesmo se outro abrir antes da resposta', async () => {
  const resetPdfTemplate = vi.fn().mockResolvedValue(undefined);
  const injector = Injector.create({
    providers: [{ provide: LINTEL_API, useValue: { artifacts: { resetPdfTemplate } } }, { provide: Confirm }],
  });
  const dialog = runInInjectionContext(injector, () => new PdfTemplateDialog());
  const project = signal({ id: 'A' });
  Object.defineProperty(dialog, 'project', { value: project });

  const done = (dialog as unknown as { reset(): Promise<void> }).reset();
  project.set({ id: 'B' });
  injector.get(Confirm).answer(true);
  await done;

  expect(resetPdfTemplate).toHaveBeenCalledExactlyOnceWith('A');
});

it('salvar grava no projeto em que o modelo foi carregado, mesmo se outro abrir antes', async () => {
  const savePdfTemplate = vi.fn().mockResolvedValue(undefined);
  const view = { template: { company: 'Empresa A', color: '', footer: '', cover: true, logo: null, sections: [] }, documentSections: [], logo: null, saved: true, problem: null, locked: false };
  const injector = Injector.create({
    providers: [{ provide: LINTEL_API, useValue: { artifacts: { savePdfTemplate, pdfTemplate: async () => view } } }, { provide: Confirm }],
  });
  const dialog = runInInjectionContext(injector, () => new PdfTemplateDialog());
  const project = signal({ id: 'A' });
  Object.defineProperty(dialog, 'project', { value: project });
  const actions = dialog as unknown as { load(): Promise<void>; save(): Promise<void> };

  await actions.load();
  project.set({ id: 'B' });
  await actions.save();

  expect(savePdfTemplate).toHaveBeenCalledExactlyOnceWith('A', expect.objectContaining({ company: 'Empresa A' }), null);
});
