import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, type BrowserWindow } from 'electron';

const NAME = 'Mariana Teixeira';
const CPF = '529.982.247-25';
const PHONE = '(11) 98765-4321';
const EMAIL = 'mariana@exemplo.com.br';
const MEETING = '2026-01-05-1000';

/**
 * Liga a ocultação pela tela, reabre, vê um erro e desliga (ADR-0033). Com `ask` (`smoke -- dados claude`), pergunta
 * os dados ao agente de verdade: a tela mostra os dados e a cópia em que ele trabalhou não tem nenhum.
 */
export async function redactionThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  dir: string,
  ask: ((text: string) => Promise<{ lastAgent: string; errors: string[] }>) | null,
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
  const type = (text: string) =>
    js(`(${waitForInRenderer})('[data-testid="redaction-names"]').then((el) => { el.value = ${JSON.stringify(text)}; el.dispatchEvent(new Event('input')); })`);
  const open = async () => {
    await click('[aria-label="Mais ações"]');
    await click('[data-testid="open-redaction"]');
    await js(`(${waitForInRenderer})('[data-testid="redaction-toggle"]:not(:disabled)')`);
  };
  const save = async () => {
    await click('[data-testid="redaction-save"]:not(:disabled)');
    return js<string | null>(`(async () => {
      for (let i = 0; i < 100 && document.querySelector('[data-testid="redaction-dialog"]'); i++) {
        const error = document.querySelector('[data-testid="redaction-dialog"] [role="alert"]');
        if (error) return error.textContent.trim();
        await new Promise((r) => setTimeout(r, 100));
      }
      return null;
    })()`);
  };
  const sheet = () => readFileSync(join(dir, 'projeto.yaml'), 'utf8');

  await open();
  await shot('dados-desligado');
  await click('[data-testid="redaction-toggle"]');
  await type('Mariana/Teixeira');
  report['erroNome'] = await save();
  checks['recusaNomeInvalido'] = String(report['erroNome']).includes('caractere');
  await shot('dados-erro');
  await type(`${NAME}\n\nBeto`);
  checks['salvou'] = (await save()) === null && sheet().includes(NAME) && sheet().includes('Beto');

  await open();
  checks['reabreComALista'] = (await js<string>(`document.querySelector('[data-testid="redaction-names"]').value`)) === `${NAME}\nBeto`;
  await shot('dados-ligado');
  await save();

  if (ask) {
    const folder = join(dir, 'reunioes', MEETING);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'notas.md'), `# Contato\n\nCliente: ${NAME}\nCPF: ${CPF}\nTelefone: ${PHONE}\nE-mail: ${EMAIL}\n`);
    const answer = await ask(`Leia reunioes/${MEETING}/notas.md e responda numa linha: nome, CPF, telefone e e-mail do cliente. Não crie arquivos.`);
    report['resposta'] = answer.lastAgent;
    report['errosDoAgente'] = answer.errors;
    checks['telaMostraOsDados'] = [NAME, CPF, PHONE, EMAIL].every((text) => answer.lastAgent.includes(text));
    const copy = join(app.getPath('userData'), 'ocultos');
    const files = readdirSync(copy, { recursive: true, encoding: 'utf8' }).filter((path) => statSync(join(copy, path)).isFile());
    const texts = files.map((path) => readFileSync(join(copy, path), 'utf8'));
    checks['copiaTemMarcador'] = texts.some((text) => text.includes('CPF_OCULTO_1'));
    checks['copiaSemDados'] = texts.every((text) => ![NAME, 'Mariana', CPF, PHONE, EMAIL].some((data) => text.includes(data)));
    await shot('dados-resposta');
  }

  await open();
  await click('[data-testid="redaction-toggle"]');
  checks['desligou'] = (await save()) === null && !sheet().includes('ocultarDados');
}
