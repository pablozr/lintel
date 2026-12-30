import { describe, expect, it } from 'vitest';
import { MAX_VTT_BYTES, parseVtt, vttTranscript } from './vtt';

const bytes = (text: string) => new TextEncoder().encode(text);
const vtt = (...blocks: string[]) => bytes(['WEBVTT', ...blocks].join('\n\n'));
const cue = (start: string, end: string, text: string) => `${start} --> ${end}\n${text}`;
const spoken = (input: Uint8Array) => parseVtt(input).map(({ name, text }) => [name, text]);

// Arquivos fictícios, montados no formato de cada serviço.
const TEAMS = [
  '\ufeffWEBVTT',
  '',
  '0f8b1c2d-aaaa-bbbb-cccc-1234567890ab/12-0',
  '00:00:01.500 --> 00:00:04.000 ',
  '<v Ana Souza>Bom dia,',
  'pessoal.</v>',
  '',
  '00:00:06.000 --> 00:00:07.200 ',
  '<v Bruno Lima>Oi, Ana &amp; time.',
  '',
].join('\r\n');

const ZOOM = [
  'WEBVTT',
  '',
  '1',
  '00:00:02.000 --> 00:00:04.000',
  'Célia Ramos: Recebemos 40 encomendas por dia.',
  '',
  '2',
  '00:00:05.500 --> 00:00:08.000',
  'Renan (Produção): Atenção: às 10:30 sai o forno.',
].join('\n');

const MEET = [
  'WEBVTT - reunião',
  'Kind: captions',
  '',
  '00:03.000 --> 00:05.000 align:start position:0%',
  'Maria da Silva: Vamos começar?',
  '',
  '00:06.000 --> 00:07.000',
  'João: Vamos.',
].join('\n');

describe('parseVtt', () => {
  it('lê um VTT no formato do Teams: BOM, CRLF, identificador, tag v com e sem fechamento', () => {
    expect(parseVtt(bytes(TEAMS))).toEqual([
      { startMs: 1500, endMs: 4000, name: 'Ana Souza', text: 'Bom dia, pessoal.' },
      { startMs: 6000, endMs: 7200, name: 'Bruno Lima', text: 'Oi, Ana & time.' },
    ]);
  });

  it('lê um VTT no formato do Zoom, com o nome antes dos dois-pontos', () => {
    expect(parseVtt(bytes(ZOOM))).toEqual([
      { startMs: 2000, endMs: 4000, name: 'Célia Ramos', text: 'Recebemos 40 encomendas por dia.' },
      { startMs: 5500, endMs: 8000, name: 'Renan (Produção)', text: 'Atenção: às 10:30 sai o forno.' },
    ]);
  });

  it('lê um VTT no formato suposto do Meet: cabeçalho com texto, horas opcionais e ajustes', () => {
    expect(parseVtt(bytes(MEET))).toEqual([
      { startMs: 3000, endMs: 5000, name: 'Maria da Silva', text: 'Vamos começar?' },
      { startMs: 6000, endMs: 7000, name: 'João', text: 'Vamos.' },
    ]);
  });

  it('pula NOTE, STYLE, REGION, falas vazias e marcas, e decodifica entidades', () => {
    const file = vtt(
      'NOTE\nisto não é fala --> nem isto',
      'STYLE\n::cue { color: red }',
      'REGION\nid:a',
      cue('00:01.000', '00:02.000', ''),
      cue('00:02.000', '00:03.000', '<v Ana></v>'),
      cue('00:03.000', '00:04.000', '<c.yellow><i>2 &lt; 3</i></c> e 4 < 5 &#233; &#xE9; &nbsp;fim <00:00:03.500>&naoexiste;'),
    );
    expect(spoken(file)).toEqual([[null, '2 < 3 e 4 < 5 é é fim &naoexiste;']]);
  });

  it('separa duas vozes na mesma fala', () => {
    const file = vtt(cue('00:01.000', '00:02.000', '<v.loud Ana>Sim.</v> <v Bruno>Não.</v>'));
    expect(spoken(file)).toEqual([['Ana', 'Sim.'], ['Bruno', 'Não.']]);
  });

  it.each([
    'Atenção: amanhã não tem reunião.',
    'Obs: falta o contrato.',
    '10:30 é o horário.',
    'Então ficou assim: sexta.',
    'Ele disse: pode ser.',
  ])('não trata como nome: %s', (text) => {
    expect(spoken(vtt(cue('00:01.000', '00:02.000', text)))).toEqual([[null, text]]);
  });

  it('só tira nomes dos dois-pontos quando a maioria das falas começa com um', () => {
    const file = vtt(
      cue('00:01.000', '00:02.000', 'Então vamos.'),
      cue('00:03.000', '00:04.000', 'Entrega: sexta.'),
      cue('00:05.000', '00:06.000', 'Certo.'),
    );
    expect(spoken(file).map(([name]) => name)).toEqual([null, null, null]);
  });

  it('com tag v no arquivo, os dois-pontos são texto', () => {
    const file = vtt(cue('00:01.000', '00:02.000', '<v Ana>Oi.'), cue('00:03.000', '00:04.000', 'Bruno: oi.'));
    expect(spoken(file)).toEqual([['Ana', 'Oi.'], [null, 'Bruno: oi.']]);
  });

  it('aceita tempos sem zero à esquerda, como na documentação do Teams', () => {
    expect(parseVtt(vtt(cue('0:0:0.0', '0:1:5.32', '<v Ana>Oi.')))).toMatchObject([{ startMs: 0, endMs: 65_320 }]);
  });

  it('lê UTF-16 com BOM', () => {
    const text = `\ufeffWEBVTT\n\n${cue('00:01.000', '00:02.000', '<v Ana>Olá')}`;
    const little = Buffer.from(text, 'utf16le');
    const big = Buffer.from(little).swap16();
    for (const input of [little, big]) expect(spoken(new Uint8Array(input))).toEqual([['Ana', 'Olá']]);
  });

  it.each<[string, Uint8Array, RegExp]>([
    ['vazio', bytes(''), /vazio/],
    ['SRT', bytes('1\n00:00:01,000 --> 00:00:02,000\noi'), /não é um VTT/],
    ['binário', new Uint8Array([87, 69, 66, 86, 84, 84, 0, 1]), /não é um VTT/],
    ['Latin-1', new Uint8Array([...bytes('WEBVTT\n\n00:01.000 --> 00:02.000\n'), 0xe9]), /UTF-8/],
    ['sem falas', vtt('NOTE nada'), /nenhuma fala/],
    ['grande demais', new Uint8Array(MAX_VTT_BYTES + 1), /5 MB/],
    ['tempo inválido', vtt(cue('00:01.000', '00:61.000', 'oi')), /linha 3/],
    ['fim antes do início', vtt(cue('00:05.000', '00:01.000', 'oi')), /linha 3/],
  ])('recusa arquivo %s', (_, input, message) => {
    expect(() => parseVtt(input)).toThrow(message);
  });

  it('não trava em linhas hostis', () => {
    const hostile = vtt(cue('00:01.000', '00:02.000', `${'<'.repeat(200_000)}${'&'.repeat(200_000)} ${'a:'.repeat(100_000)}`));
    const timing = vtt(`${'1'.repeat(400_000)}: --> 2\noi`);
    const started = Date.now();
    expect(parseVtt(hostile)).toHaveLength(1);
    expect(() => parseVtt(timing)).toThrow(/linha 3/);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('vttTranscript', () => {
  const line = (startMs: number, endMs: number, name: string | null, text: string) => ({ startMs, endMs, name, text });

  it('dá um falante nomeável a cada nome, na ordem em que falam, sem inventar tempo por palavra', () => {
    const transcript = vttTranscript([line(0, 1000, 'Ana', 'Oi.'), line(2000, 3000, 'Bruno', 'Oi.'), line(4000, 5000, null, 'Hum.')]);
    expect(transcript.names).toEqual({ 'sistema:0': 'Ana', 'sistema:1': 'Bruno' });
    expect(transcript.segments.map((s) => [s.speaker, s.track, s.words])).toEqual([
      ['sistema:0', 'sistema', []],
      ['sistema:1', 'sistema', []],
      ['outros', 'sistema', []],
    ]);
  });

  it('une falas seguidas da mesma pessoa até o ponto final, uma pausa ou 30 s', () => {
    const transcript = vttTranscript([
      line(0, 1000, 'Ana', 'Eu acho que'),
      line(1200, 2000, 'Ana', 'dá certo.'),
      line(2100, 3000, 'Ana', 'Outra frase'),
      line(9000, 10_000, 'Ana', 'depois da pausa'),
      line(10_100, 45_000, 'Ana', 'longa demais'),
    ]);
    expect(transcript.segments.map((s) => [s.startMs, s.endMs, s.text])).toEqual([
      [0, 2000, 'Eu acho que dá certo.'],
      [2100, 3000, 'Outra frase'],
      [9000, 10_000, 'depois da pausa'],
      [10_100, 45_000, 'longa demais'],
    ]);
  });

  it('ordena pelo início e não deixa duas falas com o mesmo intervalo', () => {
    const transcript = vttTranscript([line(5000, 6000, 'Ana', 'b'), line(1000, 2000, 'Ana', 'a.'), line(1000, 2000, 'Bruno', 'c.')]);
    expect(transcript.segments.map((s) => [s.startMs, s.endMs])).toEqual([[1000, 2000], [1000, 2001], [5000, 6000]]);
  });
});

describe('arquivo hostil', () => {
  const file = (body: string) => new TextEncoder().encode(`WEBVTT\n\n${body}`);

  it('não trava com um mar de espaços depois de <v', () => {
    const lines = parseVtt(file(`00:01.000 --> 00:02.000\noi <v${' '.repeat(200_000)}`));
    expect(lines).toHaveLength(1);
  }, 5_000);

  it('não trava com milhares de falas no mesmo intervalo e ainda as distingue', () => {
    const lines = Array.from({ length: 60_000 }, () => ({ startMs: 0, endMs: 1, name: null, text: 'a.' }));
    const { segments } = vttTranscript(lines);
    expect(new Set(segments.map((s) => s.endMs)).size).toBe(60_000);
  }, 5_000);

  it('não trava ao unir centenas de milhares de falas curtas', () => {
    const lines = Array.from({ length: 200_000 }, () => ({ startMs: 0, endMs: 1, name: null, text: 'a' }));
    expect(vttTranscript(lines).segments).toHaveLength(1);
  }, 5_000);
});
