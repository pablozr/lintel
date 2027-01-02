import { expect, it, vi } from 'vitest';
import { readable, readableText } from './errors';

const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
const lock = "fatal: Unable to create 'C:/fora/.git/index.lock': File exists.\n\nAnother git process seems to be running in this repository\n";

it.each([
  ['ENOSPC: no space left on device, write', /^O disco está cheio\. Libere espaço/],
  ["EBUSY: resource busy or locked, open 'C:\\fora\\a.json'", /^Outro programa/],
  ["EPERM: operation not permitted, rename 'C:\\fora\\a' -> 'C:\\fora\\b'", /^Outro programa/],
  ["EACCES: permission denied, open 'C:\\fora\\a.json'", /^Outro programa/],
  [lock, /^O git deste projeto está ocupado/],
  ["fatal: cannot lock ref 'HEAD': Unable to create 'C:/fora/.git/HEAD.lock': File exists.", /^O git deste projeto está ocupado/],
  ['error: could not lock config file C:/fora/.git/config: File exists', /^O git deste projeto está ocupado/],
  ['fatal: cannot lock references', /^O git deste projeto está ocupado/],
  ['error: could not lock config file C:/fora/.git/config: Permission denied', /^Outro programa/],
  ['error: unable to write file x: No space left on device', /^O disco está cheio/],
  ["fatal: Unable to create 'C:/fora/.git/index.lock': Permission denied\n", /^Outro programa/],
  ['error: insufficient permission for adding an object to repository database .git/objects\nerror: Error building trees', /^Outro programa/],
  ["fatal: sha1 file 'C:/fora/.git/index.lock' write error. Out of diskspace", /^O disco está cheio/],
  ['The following paths are ignored by one of your .gitignore files:\nreunioes\nhint: Use -f if you really want to add them.', /^Este projeto manda o git ignorar/],
])('%s vira uma frase, e o original fica no log', (raw, phrase) => {
  log.mockClear();
  const error = new Error(raw);
  const shown = (readable(error) as Error).message;
  expect(shown).toMatch(phrase);
  // O arquivo pode ser o banco do app ou um PDF em qualquer pasta.
  expect(shown).not.toMatch(/disco do projeto|arquivo do projeto/);
  expect(shown).not.toMatch(/C:|fatal|\n|E[A-Z]{4}/);
  expect(log).toHaveBeenCalledWith(error);
});

it('dentro de outra frase, troca só a causa e não dobra o ponto', () => {
  const cause = new Error(lock);
  expect(readableText(new Error(`A gravação parou: ${lock}. O áudio foi guardado.`, { cause }))).toMatch(
    /^A gravação parou: O git deste projeto [^]*[^.]\. O áudio foi guardado\.$/,
  );
  const twice = new Error(`Fora: dentro: ${lock.trim()}`, { cause: new Error(`dentro: ${lock}`, { cause }) });
  expect(readableText(twice)).toMatch(/^Fora: dentro: O git deste projeto/);
});

it('a saída de um hook não é confundida com erro do git', () => {
  const hook = new Error('teste falhou: No space left on device\nlint: Permission denied');
  expect(readable(hook)).toBe(hook);
});

it('o que já se lê, ou não é do disco nem do git, passa como está', () => {
  log.mockClear();
  const circular = new Error('a');
  circular.cause = circular;
  const others = [new Error('A fala não pode ficar vazia.'), new Error('spawn EPERM'), new Error('git@x.com: Permission denied (publickey).'), circular, 'texto', null];
  for (const error of others) expect(readable(error)).toBe(error);
  expect(readableText('texto')).toBe('texto');
  expect(log).not.toHaveBeenCalled();
});
