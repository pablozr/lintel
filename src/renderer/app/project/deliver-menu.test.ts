import '@angular/compiler';
import { ElementRef, Injector, runInInjectionContext } from '@angular/core';
import { expect, it, vi } from 'vitest';
import { DeliverMenu } from './deliver-menu';

vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: () => ({ destroy() {} }) }));

function menu() {
  const inside = {};
  const trigger = { focus: vi.fn() };
  const host = { nativeElement: { contains: (node: unknown) => node === inside } };
  const injector = Injector.create({ providers: [{ provide: ElementRef, useValue: host }] });
  const component = runInInjectionContext(injector, () => new DeliverMenu());
  Object.assign(component, { trigger: () => ({ nativeElement: trigger }), busy: () => false, items: () => [] });
  return { component, trigger, inside };
}

const key = (name: string) => ({ key: name, preventDefault: vi.fn(), stopPropagation: vi.fn() }) as unknown as KeyboardEvent;

it('Esc fecha o menu, devolve o foco ao botão e não fecha o painel por baixo', () => {
  const { component, trigger } = menu();
  component['toggle']();
  const escape = key('Escape');
  component['keys'](escape);
  expect(component['open']()).toBe(false);
  expect(trigger.focus).toHaveBeenCalledOnce();
  expect(escape.stopPropagation).toHaveBeenCalledOnce();
});

it('com o menu fechado, Esc segue para quem estiver por baixo', () => {
  const { component } = menu();
  const escape = key('Escape');
  component['keys'](escape);
  expect(escape.stopPropagation).not.toHaveBeenCalled();
});

it('escolher uma ação fecha o menu e devolve o foco; clicar fora só fecha', () => {
  const { component, trigger, inside } = menu();
  const chosen = vi.fn();
  component.pdf.subscribe(chosen);
  component['toggle']();
  component['choose'](component.pdf);
  expect(chosen).toHaveBeenCalledOnce();
  expect(component['open']()).toBe(false);
  expect(trigger.focus).toHaveBeenCalledOnce();

  component['toggle']();
  component['dismiss']({ target: inside } as unknown as Event);
  expect(component['open']()).toBe(true);
  component['dismiss']({ target: {} } as unknown as Event);
  expect(component['open']()).toBe(false);
  expect(trigger.focus).toHaveBeenCalledOnce();
});

it('enquanto o pacote é montado, o botão continua focável e não abre', () => {
  const { component } = menu();
  Object.assign(component, { busy: () => true });
  component['toggle']();
  expect(component['open']()).toBe(false);
});

it('as setas dão a volta no menu; Home e End vão às pontas', () => {
  const { component } = menu();
  const items = ['pdf', 'pacote', 'issues'].map((name) => ({ name, focus: vi.fn() }));
  Object.assign(component, { items: () => items.map((nativeElement) => ({ nativeElement })) });
  component['toggle']();
  const press = (name: string, target: unknown) => {
    items.forEach((item) => item.focus.mockClear());
    component['keys']({ ...key(name), target } as KeyboardEvent);
    return items.find((item) => item.focus.mock.calls.length)?.name;
  };
  expect([press('ArrowDown', items[2]), press('ArrowUp', items[0]), press('ArrowUp', 'botão'), press('End', items[0]), press('Home', items[2])]).toEqual(['pdf', 'issues', 'issues', 'issues', 'pdf']);
});
