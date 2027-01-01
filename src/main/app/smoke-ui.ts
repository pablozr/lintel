import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';

type Js = <T>(code: string) => Promise<T>;

export function smokeUi(win: BrowserWindow, js: Js, waitFor: string) {
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const shot = async (name: string, scroll?: string) => {
    if (!shots) return;
    if (scroll) await js(`document.querySelector(${JSON.stringify(scroll)}).scrollIntoView({ block: 'center' })`);
    await new Promise((resolve) => setTimeout(resolve, 500));
    writeFileSync(join(shots, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const find = (selector: string) => `(${waitFor})(${JSON.stringify(selector)})`;
  const click = (selector: string) => js(`${find(selector)}.then((el) => { el.click(); return true; })`);
  const has = (selector: string) => js<boolean>(`(${waitFor})(${JSON.stringify(selector)}, 10000).then(() => true, () => false)`);
  const text = (selector: string) => js<string>(`${find(selector)}.then((el) => el.innerText)`);
  /** Aprovar leva para a etapa seguinte; o smoke confere isso e volta para a aprovada. */
  const approve = async (by: string) => {
    await click('[data-testid="approve"]:not(:disabled)');
    return js<boolean>(`(async () => {
      const el = await ${find('[data-testid="approver-input"]')};
      const steps = [...document.querySelectorAll('.trilho .passo')];
      const at = steps.findIndex((s) => s.hasAttribute('aria-current'));
      el.value = ${JSON.stringify(by)};
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      if (at < steps.length - 1) {
        await (${waitFor})('.trilho .passo:nth-of-type(' + (at + 2) + ')[aria-current]', 10000);
        document.querySelectorAll('.trilho .passo')[at].click();
      }
      for (let i = 0; i < 100; i++) {
        if (document.querySelector('[data-testid="approval"]')?.textContent.includes(${JSON.stringify('Aprovada por ' + by)})) return true;
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    })()`);
  };
  const reopen = (stage: 'requisitos' | 'roadmap', selector: string, expand = false) =>
    js(`(async () => {
      const waitFor = ${waitFor};
      const via = ${stage === 'requisitos' ? 2 : 3};
      document.querySelectorAll('.trilho .passo')[via - 1].click();
      await waitFor('.trilho .passo:nth-of-type(' + via + ')[aria-current]', 10000);
      document.querySelectorAll('.trilho .passo')[${stage === 'requisitos' ? 2 : 4}].click();
      if (${/"(coverage|agenda)"/.test(selector)}) {
        // As seções dos requisitos moram na aba Pendências do painel.
        const toggle = await waitFor('[data-testid="toggle-conversation"][aria-pressed="false"]', 10000);
        toggle.click();
        (await waitFor('[data-testid="tab-pending"]', 20000)).click();
      }
      const panel = await waitFor(${JSON.stringify(selector)}, 20000);
      if (${expand}) panel.open = true;
    })()`);
  const dialog = (name: 'redaction' | 'vocabulary' | 'template', field: string, ready = field) => ({
    open: async () => {
      await click('[aria-label="Mais ações"]');
      await click(`[data-testid="open-${name}"]`);
      await js(`${find(`[data-testid="${name}-${ready}"]:not(:disabled)`)}.then(() => true)`);
    },
    type: (value: string) => js(`${find(`[data-testid="${name}-${field}"]`)}.then((el) => {
      el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event('input'));
    })`),
    save: async () => {
      await click(`[data-testid="${name}-save"]:not(:disabled)`);
      return js<string | null>(`(async () => {
        for (let i = 0; i < 100; i++) {
          const dialog = document.querySelector('[data-testid="${name}-dialog"]');
          if (!dialog) return null;
          const error = dialog.querySelector('[role="alert"]');
          if (error) return error.textContent.trim();
          await new Promise((r) => setTimeout(r, 100));
        }
        throw new Error('Tempo esgotado ao salvar ${name}');
      })()`);
    },
  });
  return { shots, shot, click, has, text, approve, reopen, dialog };
}
