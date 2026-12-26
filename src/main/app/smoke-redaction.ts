import { smokeUi } from './smoke-ui';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { app, type BrowserWindow } from 'electron';

import type { Services } from './container';
import { copyContains } from './smoke-checks';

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
  agents: Services['workflow']['agents'],
  ask: ((text: string) => Promise<{ lastAgent: string; errors: string[]; timedOut: boolean }>) | null,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, dialog } = smokeUi(win, js, waitForInRenderer);
  const { open, type, save } = dialog('redaction', 'names', 'toggle');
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
    const agent = agents[process.env['LINTEL_SMOKE_PROVIDER'] as keyof typeof agents];
    const run = agent.run;
    const sensitive = (text: string) => [NAME, 'Mariana', CPF, PHONE, EMAIL].some((data) => text.toLowerCase().includes(data.toLowerCase()));
    let copy = '';
    agent.run = (input) => {
      const path = relative(join(app.getPath('userData'), 'ocultos'), input.cwd);
      copy = input.cwd;
      checks['pedidoOculto'] = !sensitive(input.prompt) && ['PESSOA_OCULTA_', 'CPF_OCULTO_', 'TELEFONE_OCULTO_', 'EMAIL_OCULTO_'].every((marker) => input.prompt.split('\n')[0]?.includes(marker));
      checks['copiaSemDados'] = !!path && !isAbsolute(path) && !path.startsWith('..') && !copyContains(copy, sensitive);
      checks['copiaTemMarcador'] = checks['copiaSemDados'] && readFileSync(join(copy, 'reunioes', MEETING, 'notas.md'), 'utf8').includes('CPF_OCULTO_1');
      if (!checks['pedidoOculto'] || !checks['copiaTemMarcador']) throw new Error('Ocultação incompleta. Envio cancelado.');
      return run.call(agent, input);
    };
    const answer = await ask(`Confirme os dados de ${NAME}, ${CPF}, ${PHONE}, ${EMAIL}. Leia reunioes/${MEETING}/notas.md e responda numa linha: nome, CPF, telefone e e-mail do cliente. Não crie arquivos.`)
      .finally(() => { agent.run = run; });
    report['resposta'] = answer.lastAgent;
    report['errosDoAgente'] = answer.errors;
    checks['telaMostraOsDados'] = !answer.timedOut && !answer.errors.length && [NAME, CPF, PHONE, EMAIL].every((text) => answer.lastAgent.includes(text));
    checks['copiaAposResposta'] = !!checks['copiaSemDados'] && !copyContains(copy, sensitive);
    await shot('dados-resposta');
  }

  await open();
  await click('[data-testid="redaction-toggle"]');
  checks['desligou'] = (await save()) === null && !sheet().includes('ocultarDados');
}
