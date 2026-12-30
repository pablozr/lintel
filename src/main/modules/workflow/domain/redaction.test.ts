import { describe, expect, it } from 'vitest';
import { REDACTION_NOTE, redactionFingerprint, Redactor, UnmaskStream } from './redaction';

const CPFS = ['529.982.247-25', '52998224725', '529 982 247 25', '529982247-25', '111.444.777-35', '123.456.789-00', '529.982.247 - 25'];
const PHONES = [
  '(11) 98765-4321', '11 98765-4321', '11987654321', '+55 11 98765-4321', '+5511987654321', '5511987654321', '(011) 3333-4444',
  '11 3333-4444', '1133334444', '98765-4321', '987654321', '3333-4444', '3333 4444', '(21) 9 8765 4321', '11.98765.4321', '+55 (11) 98765-4321', '33334444',
];
const EMAILS = [
  'ana@empresa.com', 'ana.souza+nota@mail.empresa.com.br', 'JOAO_99@x.io', 'joão@empresa.com', 'ana arroba empresa ponto com',
  'ana ponto souza arroba empresa ponto com ponto br', 'ana arroba empresa.com', 'ana.souza arroba gmail . com',
];
const FRAMES = [(v: string) => v, (v: string) => `Anota aí: ${v}.`, (v: string) => `contato: "${v}", ok`, (v: string) => `(${v})\n`, (v: string) => `| a | ${v} |`];

describe('mask', () => {
  it.each([...CPFS.map((v) => [v, 'CPF']), ...PHONES.map((v) => [v, 'TELEFONE']), ...EMAILS.map((v) => [v, 'EMAIL'])])('esconde %s e devolve igual', (value, kind) => {
    for (const frame of FRAMES) {
      const redactor = new Redactor([]);
      const masked = redactor.mask(frame(value!));
      expect(masked).not.toContain(value);
      expect(masked.replace(/_\d+/, '')).not.toMatch(/\d/);
      expect(masked).toMatch(new RegExp(`${kind}_OCULTO_1`));
      expect(redactor.unmask(masked)).toBe(frame(value!));
    }
  });

  it.each([
    'reunioes/2026-12-17-1430/transcricao.md', '2026-12-17 14:30', '17/12/2026', '2026-2027', '2000-3000', '20261217', 'v1.2.3', '`12:30`',
    'R$ 12.500,00', '35 entidades e 300 kg', 'angular@22.0.1', '@angular/core', '5d978ad940ff94f4a2c6b089c6f6a6cf842d289f', '1766649600000', '0.91234567890',
    'RF-012, RNF-003', '12.345.678/0001-90', 'reunioes/2026-01-05-2130 2026-01-06',
    'taxa 0,91234567890', 'é 0,33333333, ou um terço', 'total: 1.234,33333333', 'R$ 33334444,50, à vista', 'R$ 11987654321,30', '1,2026-12-29,2', '1,20261229', 'fase 9 2019-2020', '11 2019-2020', '98 2019-2020', 'reuniao-25-9-2019-2030', '25.9.2019 2020',
  ])('não mexe em %s', (text) => {
    expect(new Redactor(['Ana Souza']).mask(text)).toBe(text);
  });

  it.each([
    ['1,529.982.247-25', '1,CPF_OCULTO_1'],
    ['1,11987654321', '1,TELEFONE_OCULTO_1'],
    ['0,11987654321', '0,TELEFONE_OCULTO_1'],
    ['1,33334444,50', '1,TELEFONE_OCULTO_1,50'],
    ['0,33334444,Ana', '0,TELEFONE_OCULTO_1,Ana'],
    ['id,fone\n0,1133334444\n1,987654321', 'id,fone\n0,TELEFONE_OCULTO_1\n1,TELEFONE_OCULTO_2'],
    ['\ufeff0,1133334444', '\ufeff0,TELEFONE_OCULTO_1'],
    ['nota\ufeff0,33334444', 'nota\ufeff0,TELEFONE_OCULTO_1'],
    ['1.234,33334444', '1.234,TELEFONE_OCULTO_1'],
    ['taxa 0,5511987654321', 'taxa 0,TELEFONE_OCULTO_1'],
    ['taxa 0,011987654321', 'taxa 0,TELEFONE_OCULTO_1'],
    ['11987654321,30', 'TELEFONE_OCULTO_1,30'],
    ['1133334444,30', 'TELEFONE_OCULTO_1,30'],
    ['98765-4321,98765-4322', 'TELEFONE_OCULTO_1,TELEFONE_OCULTO_2'],
    ['Ana,R$ 1.234,1133334444', 'Ana,R$ 1.234,TELEFONE_OCULTO_1'],
    ['R$ 1.234,1133334444', 'R$ 1.234,TELEFONE_OCULTO_1'],
    ['Ana, 1.234,1133334444', 'Ana, 1.234,TELEFONE_OCULTO_1'],
    ['Ana,-1.234,1133334444', 'Ana,-1.234,TELEFONE_OCULTO_1'],
    ['Ana,US$ 0,33334444', 'Ana,US$ 0,TELEFONE_OCULTO_1'],
    ['Ana,Valor 1.234,1133334444', 'Ana,Valor 1.234,TELEFONE_OCULTO_1'],
    ['id,fone\n  0,1133334444\n- 0,1133334445', 'id,fone\n  0,TELEFONE_OCULTO_1\n- 0,TELEFONE_OCULTO_2'],
    ['7,Bia,52998224725,1133334444,2026-12-29', '7,Bia,CPF_OCULTO_1,TELEFONE_OCULTO_1,2026-12-29'],
  ])('em CSV, esconde %s', (text, expected) => {
    const redactor = new Redactor([]);
    expect(redactor.mask(text)).toBe(expected);
    expect(redactor.unmask(expected)).toBe(text);
  });

  it.each(['(11) 92019-2020', '11 9 2019-2020', '+55 11 92019-2020', '01192019-2020', '92019-2020'])('esconde o celular %s, que parece um par de anos', (text) => {
    const redactor = new Redactor([]);
    expect(redactor.mask(text)).toBe('TELEFONE_OCULTO_1');
    expect(redactor.unmask('TELEFONE_OCULTO_1')).toBe(text);
  });

  it.each([
    ['Ana Souza arroba empresa ponto com', 'EMAIL_OCULTO_1'],
    ['Ana Souza@empresa.com', 'EMAIL_OCULTO_1'],
    ['bia arroba empresa ponto com. Ana Souza falou', 'EMAIL_OCULTO_1 falou'],
    ['529 982 247 25 arroba empresa ponto com', 'EMAIL_OCULTO_1'],
    ['(11) 98765-4321 arroba empresa ponto com', 'EMAIL_OCULTO_1'],
    // Encostados: dois marcadores colados não teriam volta.
    ['ana arroba empresa ponto com-(11) 98765-4321', 'EMAIL_OCULTO_1'],
    ['ana@x.com_bia@x.com', 'EMAIL_OCULTO_1'],
    ['Grupo 11 98765-4321', 'TELEFONE_OCULTO_1'],
    // Um dígito encostado viraria parte do número do marcador, e a volta traria outro dado.
    ['ana@x.com1', 'EMAIL_OCULTO_1'],
    ['ana@x.com1b2, ana@x.com', 'EMAIL_OCULTO_1, EMAIL_OCULTO_2'],
    ['ana@x.com1bia@x.com', 'EMAIL_OCULTO_1'],
  ])('não deixa sobra quando dois dados se tocam em %s', (text, expected) => {
    const redactor = new Redactor(['Ana Souza', 'Grupo 11']);
    expect(redactor.mask(text)).toBe(expected);
    expect(redactor.unmask(expected)).toBe(text);
  });

  it('preserva o identificador longo e encontra e-mails depois de candidatos inválidos', () => {
    const redactor = new Redactor([]);
    const prefix = 'x'.repeat(16_384);
    const text = prefix + ' @incompleto inválido@área+teste@empresa.com e Bia ARROBA equipe ponto com';
    const masked = redactor.mask(text);
    expect(masked).toBe(prefix + ' @incompleto inválido@EMAIL_OCULTO_1 e EMAIL_OCULTO_2');
    expect(redactor.unmask(masked)).toBe(text);
  });

  it('o mesmo dado escrito de dois jeitos tem o mesmo número', () => {
    const redactor = new Redactor([]);
    expect(redactor.mask('52998224725 e 529.982.247-25')).toBe('CPF_OCULTO_1 e CPF_OCULTO_1B');
    expect(redactor.mask('+55 11 98765-4321 ou (11) 98765-4321')).toBe('TELEFONE_OCULTO_1 ou TELEFONE_OCULTO_1B');
    expect(redactor.mask('ana@x.com, ana arroba x ponto com')).toBe('EMAIL_OCULTO_1, EMAIL_OCULTO_1B');
  });
});

describe('nomes', () => {
  it('esconde o nome, a grafia sem acento e cada parte dele, sempre com o número da pessoa', () => {
    const redactor = new Redactor(['João Dias', 'Heloísa']);
    const text = 'JOAO DIAS falou com heloisa. João pediu dois dias; Dias confirmou. ata/joao-dias.md, Joãozinho';
    const masked = redactor.mask(text);
    expect(masked).toBe(
      'PESSOA_OCULTA_1B falou com PESSOA_OCULTA_2B. PESSOA_OCULTA_1C pediu dois dias; PESSOA_OCULTA_1D confirmou. ata/PESSOA_OCULTA_1E.md, Joãozinho',
    );
    expect(redactor.unmask(masked)).toBe(text);
    expect(redactor.unmask('PESSOA_OCULTA_1')).toBe('João Dias');
  });

  it('nome com o acento em caractere separado também sai', () => {
    const text = 'O João Dias falou.'.normalize('NFD');
    const redactor = new Redactor(['João Dias']);
    expect(redactor.mask(text)).toBe('O PESSOA_OCULTA_1B falou.');
    expect(redactor.unmask(redactor.mask(text))).toBe(text);
  });

  it.each([
    ['김민준', '김민준 falou', 'PESSOA_OCULTA_1 falou'],
    ['김민준', '저는김민준입니다', '저는PESSOA_OCULTA_1입니다'],
    ['김민준', '김민준'.normalize('NFD'), 'PESSOA_OCULTA_1B'],
    ['김 민준', '민준은 김 민준', 'PESSOA_OCULTA_1B은 PESSOA_OCULTA_1'],
    ['Kim 민준', 'Kim 민준씨', 'PESSOA_OCULTA_1씨'],
    ['王小明', '我是王小明。', '我是PESSOA_OCULTA_1。'],
    ['さとう', 'さとうさん', 'PESSOA_OCULTA_1さん'],
    ['김민준', '김민준2와 김민준', 'PESSOA_OCULTA_1B와 PESSOA_OCULTA_1'],
    ['김민준', '김민준は김민준', 'PESSOA_OCULTA_1はPESSOA_OCULTA_1'],
    ['김 민준', '김민준은', 'PESSOA_OCULTA_1B은'],
    ['김민준', '김 민준은', 'PESSOA_OCULTA_1B은'],
    ['山田太郎', '山田\u3000太郎です', 'PESSOA_OCULTA_1Bです'],
    ['林 明', '林  明 falou', 'PESSOA_OCULTA_1B falou'],
    ['林 明', '林\t明 falou', 'PESSOA_OCULTA_1B falou'],
    ['王 小明', '王 - 小明 falou', 'PESSOA_OCULTA_1B falou'],
    ['ピーター佐藤', 'ピーター 佐藤です', 'PESSOA_OCULTA_1Bです'],
    ['ピーター 林', 'ピーター林です', 'PESSOA_OCULTA_1Bです'],
    ['ジョン・スミス', 'ジョン スミスです', 'PESSOA_OCULTA_1Bです'],
    ['J・K・ローリング', 'J・K・ローリングです', 'PESSOA_OCULTA_1です'],
    ['Li・明', 'Li・明です', 'PESSOA_OCULTA_1です'],
    ['Li・Bo Wang', 'Li・Bo disse', 'PESSOA_OCULTA_1B disse'],
    ['J・K・ローリング Rowling', 'J・K・ローリングです', 'PESSOA_OCULTA_1Bです'],
    ['Müller Müller', 'Müller disse', 'PESSOA_OCULTA_1B disse'],
    ['约翰·史密斯', '史密斯说', 'PESSOA_OCULTA_1B说'],
    ['约翰·史密斯', '约翰 史密斯说', 'PESSOA_OCULTA_1B说'],
    ['约翰‧史密斯', '约翰·史密斯说', 'PESSOA_OCULTA_1B说'],
    ['ジョン･スミス', 'スミスです', 'PESSOA_OCULTA_1Bです'],
  ])('escrita sem espaço entre palavras: com %s na lista, %s', (name, text, expected) => {
    const redactor = new Redactor([name]);
    expect(redactor.mask(text)).toBe(expected);
    expect(redactor.unmask(expected)).toBe(text);
  });

  it.each([
    [['João Pedro', 'Pedro Sá'], 'Presentes: João · Pedro Sá, Rui'],
    [['João Pedro', 'Pedro Lima'], 'Presentes: joão · pedro lima, Rui'],
    [['ピーター さとう', 'さとう 々'], 'Presentes: ピーター・さとう 々, Rui'],
    [['𠮷野 𠮷', '𠮷 明'], 'Presentes: 𠮷野 𠮷 明, Rui'],
  ])('com %j na lista, o segundo nome que começa dentro do primeiro não sobra em %s', (names, text) => {
    const redactor = new Redactor(names);
    expect(redactor.mask(text)).toMatch(/^Presentes: PESSOA_OCULTA_\d[A-Z]*, Rui$/);
    expect(redactor.unmask(redactor.mask(text))).toBe(text);
  });

  it.each([
    [['Ana', 'Ana·Bia Lima'], 'ana - bia foram', 'PESSOA_OCULTA_1B - bia foram'],
    [['Ana', 'Ana·Bia Lima'], 'Ana·Bia foi', 'PESSOA_OCULTA_2B foi'],
    [['João•Pedro'], 'João•Pedro foi', 'PESSOA_OCULTA_1 foi'],
    [['João Pedro'], 'João • Pedro foi', 'PESSOA_OCULTA_1B foi'],
    [['Ana•Souza'], 'Souza foi', 'PESSOA_OCULTA_1B foi'],
    [['Li··Bo'], 'Li··Bo foi', 'PESSOA_OCULTA_1 foi'],
    [['王··明'], '王··明 foi', 'PESSOA_OCULTA_1 foi'],
    [['Ana•• Bia'], 'ana - • bia foi', 'PESSOA_OCULTA_1B foi'],
    [['Li· Bo'], 'Li· foi', 'PESSOA_OCULTA_1B foi'],
    [['Ana Li·'], 'Li· foi', 'PESSOA_OCULTA_1B foi'],
    [['Li·· Bo'], 'Li··\nBo', 'PESSOA_OCULTA_1B\nBo'],
    [['Ana das· Neves'], 'Das· foi', 'PESSOA_OCULTA_1B foi'],
    [['Li· Bo'], 'Li o texto', 'Li o texto'],
  ])('com %j na lista, o ponto no meio do nome não deixa passar %s', (names, text, expected) => {
    const redactor = new Redactor(names);
    expect(redactor.mask(text)).toBe(expected);
    expect(redactor.unmask(expected)).toBe(text);
  });

  it('com as duas grafias na lista, a parte do nome também é escondida', () => {
    for (const names of [['山田 太郎', '山田太郎'], ['山田太郎', '山田 太郎']]) expect(new Redactor(names).mask('山田さん')).not.toContain('山田');
  });

  it('dois nomes coreanos colados voltam iguais', () => {
    const redactor = new Redactor(['김민준', '이서연']);
    const masked = redactor.mask('김민준이서연');
    expect(masked).toBe('PESSOA_OCULTA_1B');
    expect(redactor.unmask(masked)).toBe('김민준이서연');
  });

  it('parte de duas pessoas ganha um número só dela', () => {
    expect(new Redactor(['Ana Souza', 'Ana Lima']).mask('Ana Lima e Ana')).toBe('PESSOA_OCULTA_2 e PESSOA_OCULTA_3');
  });

  it('a numeração continua a das execuções anteriores, mesmo com a lista mudada', () => {
    const first = new Redactor(['Ana', 'Bia']);
    first.mask('ana@x.com');
    const second = new Redactor(['Caio', 'Bia'], first.entries);
    expect(second.mask('Bia, Caio, Ana, bia@x.com')).toBe('PESSOA_OCULTA_2, PESSOA_OCULTA_3, Ana, EMAIL_OCULTO_2');
    expect(second.unmask('PESSOA_OCULTA_1')).toBe('Ana');
  });

  it('sobrenome Pessoa não estraga os marcadores', () => {
    const redactor = new Redactor(['Fernando Pessoa']);
    expect(redactor.unmask(redactor.mask('Pessoa, Fernando Pessoa'))).toBe('Pessoa, Fernando Pessoa');
  });
});

describe('unmask', () => {
  const redactor = new Redactor(['Ana Souza']);

  it('aceita o marcador com caixa trocada, com escape de markdown, em slug e com plural', () => {
    expect(redactor.unmask('pessoa_oculta_1 PESSOA\\_OCULTA\\_1 pessoa-oculta-1.md PESSOA_OCULTA_1s')).toBe('Ana Souza Ana Souza Ana Souza.md Ana Souzas');
  });

  it('marcador inventado pelo modelo fica como está', () => {
    expect(redactor.unmask('PESSOA_OCULTA_9')).toBe('PESSOA_OCULTA_9');
  });

  it('em stream, o marcador partido em qualquer ponto volta inteiro', () => {
    const text = 'A PESSOA_OCULTA_1 mandou; PESSOA_OCULTA_1, sim';
    for (let size = 1; size < 20; size++) {
      const stream = new UnmaskStream(redactor);
      let out = '';
      for (let i = 0; i < text.length; i += size) out += stream.push(text.slice(i, i + size));
      expect(out + stream.flush()).toBe('A Ana Souza mandou; Ana Souza, sim');
    }
  });
});

describe('maskFile', () => {
  it('nas correções, tira o texto original, onde o nome pode estar errado e fora da lista', () => {
    const json = JSON.stringify({ correcoes: [{ textoOriginal: 'Fala com a Mariama', texto: 'Fala com a Mariana' }] });
    expect(JSON.parse(new Redactor(['Mariana']).maskFile('reunioes/x/correcoes.json', json))).toEqual({ correcoes: [{ texto: 'Fala com a PESSOA_OCULTA_1' }] });
  });

  it.each(['correcoes', 'transcricao'])('%s.json que não abre não vai: não há como tirar só a parte que sobra', (name) => {
    const masked = new Redactor([]).maskFile(`reunioes/x/${name}.json`, '{"correcoes":[{"textoOriginal":"Fala com a Mariama"}');
    expect(masked).not.toContain('Mariama');
    expect(JSON.parse(masked)).toHaveProperty('erro');
  });

  it('outro JSON que não abre continua indo com os dados trocados', () => {
    expect(new Redactor(['Ana']).maskFile('x.json', '{"nome":"Ana"')).toBe('{"nome":"PESSOA_OCULTA_1"');
  });

  it('na transcrição, tira as palavras e não troca números do JSON', () => {
    const json = JSON.stringify({
      falantes: { 'sistema:0': 'Ana' },
      segmentos: [{ inicioMs: 33334444, texto: 'Meu telefone é 98765-4321', palavras: [{ texto: '98765' }, { texto: '4321' }] }],
    });
    const masked = new Redactor(['Ana']).maskFile('reunioes/x/transcricao.json', json);
    expect(JSON.parse(masked)).toEqual({
      falantes: { 'sistema:0': 'PESSOA_OCULTA_1' },
      segmentos: [{ inicioMs: 33334444, texto: 'Meu telefone é TELEFONE_OCULTO_1' }],
    });
  });
});

it('a impressão muda com os nomes, não com a ordem nem a caixa', () => {
  expect(redactionFingerprint(['Ana', 'Bia'])).toBe(redactionFingerprint(['bia', 'ANA']));
  expect(redactionFingerprint(['Ana'])).not.toBe(redactionFingerprint([]));
  expect(new Redactor([]).mask(REDACTION_NOTE)).toBe(REDACTION_NOTE);
});

it('aguarda o separador em identificadores longos e preserva o próximo marcador', () => {
  const stream = new UnmaskStream(new Redactor(['Ana']));
  const piece = 'x'.repeat(64);
  for (let i = 0; i < 512; i++) expect(stream.push(piece)).toBe('');
  expect(stream.push(' PESSOA_')).toBe(piece.repeat(512) + ' ');
  expect(stream.push('')).toBe('');
  expect(stream.push('OCULTA_1! fim')).toBe('Ana! ');
  expect(stream.flush()).toBe('fim');
});
