import { beforeEach, expect, it } from 'vitest';
import { StickToEnd } from './stick-to-end';

/** Uma área que rola como a do navegador: a posição nunca passa do fim. */
const box = {
  scrollHeight: 2000,
  clientHeight: 500,
  at: 0,
  get scrollTop() {
    return Math.min(this.at, Math.max(0, this.scrollHeight - this.clientHeight));
  },
  set scrollTop(value: number) {
    this.at = Math.min(value, Math.max(0, this.scrollHeight - this.clientHeight));
  },
};
let end: StickToEnd;

const scrollTo = (top: number) => {
  box.scrollTop = top;
  end.scrolled();
};
/** A altura mudou: o navegador ajusta a posição, avisa a rolagem, se houve, e depois o tamanho. */
const resize = (change: Partial<Pick<typeof box, 'scrollHeight' | 'clientHeight'>>) => {
  const before = box.scrollTop;
  Object.assign(box, change);
  box.at = box.scrollTop;
  if (box.at !== before) end.scrolled();
  end.settle();
};

beforeEach(() => {
  Object.assign(box, { scrollHeight: 2000, clientHeight: 500, at: 0 });
  end = new StickToEnd(() => box);
  end.reveal();
});

it('no fim, acompanha o texto que chega', () => {
  expect(box.scrollTop).toBe(1500);
  resize({ scrollHeight: 2100 });
  expect(box.scrollTop).toBe(1600);
  expect(end.away()).toBe(false);
});

it('quem subiu para ler fica onde está, e o botão aparece', () => {
  scrollTo(900);
  resize({ scrollHeight: 2600 });
  expect(box.scrollTop).toBe(900);
  expect(end.away()).toBe(true);
});

it('subir só um pouco já solta; o botão espera o fim sair de vista', () => {
  scrollTo(1470);
  expect(end.away()).toBe(false);
  resize({ scrollHeight: 2100 });
  expect(box.scrollTop).toBe(1470);
  expect(end.away()).toBe(true);
});

it('descer até perto do fim volta a acompanhar', () => {
  scrollTo(900);
  scrollTo(1100);
  expect(end.following()).toBe(false);
  scrollTo(1450);
  expect(end.away()).toBe(false);
  resize({ scrollHeight: 2100 });
  expect(box.scrollTop).toBe(1600);
});

it('ir para o fim volta a acompanhar', () => {
  scrollTo(100);
  end.reveal();
  expect(box.scrollTop).toBe(1500);
  resize({ scrollHeight: 2300 });
  expect(box.scrollTop).toBe(1800);
});

it('conteúdo que encolhe não conta como a pessoa subindo', () => {
  resize({ scrollHeight: 1700 });
  expect(end.following()).toBe(true);
  resize({ scrollHeight: 2400 });
  expect(box.scrollTop).toBe(1900);
});

it('o navegador ajustando a posição quando algo acima encolhe não solta', () => {
  Object.assign(box, { scrollHeight: 1900, at: 1380 });
  end.scrolled();
  end.settle();
  expect(box.scrollTop).toBe(1400);
  expect(end.following()).toBe(true);
});

it.each([['menor', 300, 1700], ['maior', 800, 1200]])('painel %s: quem acompanhava continua no fim', (_size, clientHeight, top) => {
  resize({ clientHeight });
  expect(box.scrollTop).toBe(top);
  expect(end.away()).toBe(false);
});

it('painel menor não puxa quem estava lendo', () => {
  scrollTo(900);
  resize({ clientHeight: 300 });
  expect(box.scrollTop).toBe(900);
});

it('abrir um bloco segura a posição; fechar no fim volta a acompanhar', () => {
  end.hold();
  resize({ scrollHeight: 2300 });
  expect(box.scrollTop).toBe(1500);
  expect(end.away()).toBe(true);
  resize({ scrollHeight: 2000 });
  expect(end.away()).toBe(false);
  resize({ scrollHeight: 2050 });
  expect(box.scrollTop).toBe(1550);
});

it('painel escondido não muda quem acompanha', () => {
  const open = { scrollHeight: 2000, clientHeight: 500 };
  Object.assign(box, { scrollHeight: 0, clientHeight: 0, at: 0 });
  end.scrolled();
  end.settle();
  expect(end.following()).toBe(true);
  Object.assign(box, open);
  end.settle();
  expect(box.scrollTop).toBe(1500);
});

it('trocar de conversa volta a acompanhar sem tocar na tela', () => {
  scrollTo(200);
  end.reset();
  expect(box.scrollTop).toBe(200);
  expect(end.away()).toBe(false);
  end.settle();
  expect(box.scrollTop).toBe(1500);
});

it('fechar o painel no meio da leitura não conta como chegar ao fim', () => {
  scrollTo(900);
  Object.assign(box, { scrollHeight: 0, clientHeight: 0, at: 0 });
  end.settle();
  expect(end.following()).toBe(false);
});

it('com zoom, a sobra de meio pixel no fim não solta nem mostra o botão', () => {
  box.at = 1499.5;
  end.scrolled();
  expect(end.following()).toBe(true);
  resize({ scrollHeight: 2100.5 });
  expect(box.scrollTop).toBe(1600.5);
  expect(end.away()).toBe(false);
});
