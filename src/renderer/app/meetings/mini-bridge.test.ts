/// <reference lib="dom" />
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { MiniCommand } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { MiniBridge } from './mini-bridge';
import { Recorder, type RecorderState } from './recorder';

function setup() {
  let visibility!: (open: boolean) => void;
  let command!: (command: MiniCommand) => void;
  let change!: () => void;
  const publish = vi.fn(async () => undefined);
  const mini = {
    publish,
    onVisibility: (listener: typeof visibility) => (visibility = listener),
    onCommand: (listener: typeof command) => (command = listener),
  };
  const rec = {
    state: signal<RecorderState>('gravando'),
    levels: signal({ mic: 0.5, sistema: 0.1 }),
    elapsed: signal(12),
    projectId: signal('p1'),
    notes: signal([]),
    error: signal<string | null>(null),
    onChange: (listener: () => void) => (change = listener),
    addNote: vi.fn(),
    stop: vi.fn(async () => null),
  };
  const injector = Injector.create({
    providers: [
      { provide: LINTEL_API, useValue: { mini } },
      { provide: Recorder, useValue: rec },
      { provide: Workspace, useValue: { projects: signal([{ id: 'p1', name: 'Portal' }]) } },
    ],
  });
  runInInjectionContext(injector, () => new MiniBridge());
  return { publish, rec, visibility, command, change };
}

it('só publica com a mini aberta, e publica o fim como null', () => {
  const s = setup();
  s.change();
  expect(s.publish).not.toHaveBeenCalled();
  s.visibility(true);
  expect(s.publish).toHaveBeenLastCalledWith({
    elapsed: 12, mic: 0.5, sistema: 0.1, stopping: false, project: 'Portal', notes: 0, error: null,
  });
  s.rec.state.set('fechado');
  s.change();
  expect(s.publish).toHaveBeenLastCalledWith(null);
  s.visibility(false);
  s.change();
  expect(s.publish).toHaveBeenCalledTimes(2);
});

it('executa nota e parar no Recorder', () => {
  const s = setup();
  s.command({ type: 'nota', text: 'oi' });
  s.command({ type: 'parar' });
  expect(s.rec.addNote).toHaveBeenCalledWith('oi');
  expect(s.rec.stop).toHaveBeenCalledOnce();
});
