import { describe, expect, it } from 'vitest';
import { changedTerm, findTerm, linesToReplace, replaceTerm, tidyLine } from './replace-words';

const swap = (text: string, term: string, replacement: string, caseSensitive = false) => replaceTerm(text, term, replacement, caseSensitive);

describe('troca de palavra inteira', () => {
  it('casa a palavra, não um pedaço dela', () => {
    expect(swap('sala, salas, salão, assala e sala2', 'sala', 'sela')).toBe('sela, salas, salão, assala e sala2');
    expect(swap('Ana anA banana', 'ana', 'Eva')).toBe('Eva Eva banana');
  });

  it('diferencia maiúsculas só quando pedem', () => {
    expect(swap('Sap, SAP e sap', 'sap', 'SAP')).toBe('SAP, SAP e SAP');
    expect(swap('Sap, SAP e sap', 'sap', 'ERP', true)).toBe('Sap, SAP e ERP');
  });

  it('diferencia acento', () => {
    expect(swap('e é ê', 'e', 'x')).toBe('x é ê');
    expect(swap('publico público', 'público', 'privado')).toBe('publico privado');
  });

  it('o acento composto e o decomposto são a mesma letra, e o resto da fala não muda', () => {
    const composed = 'é';
    const decomposed = 'é';
    expect(swap(`caf${decomposed} com p${decomposed} e n${composed}`, `café`, 'chá')).toBe(`chá com p${decomposed} e n${composed}`);
    expect(swap(`caf${composed} novo`, `caf${decomposed}`, 'chá')).toBe('chá novo');
    // A marca solta depois da letra não vira fronteira: "cafe" não está em "café".
    expect(swap(`caf${decomposed}`, 'cafe', 'x')).toBe(`caf${decomposed}`);
  });

  it('expressão com espaço, inclusive com espaço dobrado ou fixo na fala', () => {
    expect(swap('a nota  fiscal e a nota fiscal saem', 'nota fiscal', 'NF-e')).toBe('a NF-e e a NF-e saem');
    expect(swap('a notafiscal', 'nota fiscal', 'NF-e')).toBe('a notafiscal');
    expect(swap('a nota fiscal', '  nota   fiscal ', 'NF-e')).toBe('a NF-e');
  });

  it('pontuação colada não atrapalha', () => {
    expect(swap('(çape), çape! "çape"? çape…', 'çape', 'SAP')).toBe('(SAP), SAP! "SAP"? SAP…');
  });

  it('o termo e o substituto são texto literal', () => {
    expect(swap('usa c++ e a.b, não axb', 'a.b', 'z')).toBe('usa c++ e z, não axb');
    expect(swap('usa c++ hoje', 'c++', '$& $1 $$ \\n')).toBe('usa $& $1 $$ \\n hoje');
    expect(swap('um (x) [y]*', '(x)', 'x')).toBe('um x [y]*');
  });

  it('o substituto que contém o termo não é trocado de novo', () => {
    expect(swap('Silva e Silva', 'Silva', 'Ana Silva')).toBe('Ana Silva e Ana Silva');
  });

  it('sem termo, ou só de espaços, nada casa', () => {
    expect(findTerm('a b', '', false)).toEqual([]);
    expect(findTerm('a b', '   ', false)).toEqual([]);
  });

  it('devolve onde cada ocorrência está no texto original', () => {
    const text = 'Cafe café';
    expect(findTerm(text, 'café', false).map(({ start, end }) => text.slice(start, end))).toEqual(['café']);
  });

  it('arruma os espaços como a correção de uma fala', () => {
    expect(tidyLine('  a   b ')).toBe('a b');
  });
});

describe('falas afetadas', () => {
  const lines = ['O çape caiu.', 'Nada aqui.', 'çape, çape.', 'O SAP subiu.'];

  it('traz só as que mudam, com antes, depois e quantas ocorrências', () => {
    expect(linesToReplace(lines, 'çape', 'SAP', false)).toEqual([
      { line: 0, before: 'O çape caiu.', after: 'O SAP caiu.', count: 1 },
      { line: 2, before: 'çape, çape.', after: 'SAP, SAP.', count: 2 },
    ]);
  });

  it('termo igual ao substituto não muda nada', () => {
    expect(linesToReplace(lines, 'SAP', 'SAP', true)).toEqual([]);
    expect(linesToReplace(['sap'], 'SAP', 'SAP', false)).toHaveLength(1);
  });

  it('espaço nas pontas do substituto não entra na fala nem conta como mudança', () => {
    expect(linesToReplace(['o çape, caiu'], 'çape', ' SAP ', false)[0]?.after).toBe('o SAP, caiu');
    expect(linesToReplace(['caiu o SAP', 'o  SAP  caiu'], 'sap', 'SAP ', false)).toEqual([]);
  });

  it('apagar a palavra junta os espaços que sobraram', () => {
    expect(linesToReplace(['é tipo assim'], 'tipo', '', false)[0]?.after).toBe('é assim');
  });
});

describe('o que a pessoa corrigiu numa fala', () => {
  it('acha a palavra ou expressão trocada, sem a pontuação', () => {
    expect(changedTerm('A nota vem do çape, hoje.', 'A nota vem do SAP, hoje.')).toEqual({ term: 'çape', replacement: 'SAP' });
    expect(changedTerm('pela nota física.', 'pela NF-e.')).toEqual({ term: 'nota física', replacement: 'NF-e' });
    expect(changedTerm('o sap', 'o SAP')).toEqual({ term: 'sap', replacement: 'SAP' });
  });

  it('mantém o símbolo que faz parte da palavra', () => {
    expect(changedTerm('usa c# hoje', 'usa C# hoje')).toEqual({ term: 'c#', replacement: 'C#' });
    expect(changedTerm('usa "c++".', 'usa "C++".')).toEqual({ term: 'c++', replacement: 'C++' });
    expect(changedTerm('em .net, hoje', 'em .NET, hoje')).toEqual({ term: '.net', replacement: '.NET' });
  });

  it('oferece quando a mesma troca foi feita em vários pontos da fala', () => {
    expect(changedTerm('o sap e o Sap.', 'o SAP e o SAP.')).toEqual({ term: 'sap', replacement: 'SAP' });
    expect(changedTerm('o sap e o erp', 'o SAP e o ERP')).toBeNull();
  });

  it('não oferece quando mudou mais de um lugar, só entrou ou só saiu texto, ou nada mudou', () => {
    expect(changedTerm('um dois três', 'UM dois TRÊS')).toBeNull();
    expect(changedTerm('um três', 'um dois três')).toBeNull();
    expect(changedTerm('um dois três', 'um três')).toBeNull();
    expect(changedTerm('um', 'um')).toBeNull();
    expect(changedTerm('fim', 'fim.')).toBeNull();
  });

  it('não oferece quando o novo é o antigo com mais um símbolo', () => {
    expect(changedTerm('em C+ hoje', 'em C++ hoje')).toBeNull();
    expect(changedTerm('em c hoje', 'em C# hoje')).toBeNull();
    expect(changedTerm('em c# hoje', 'em C## hoje')).toBeNull();
  });

  it('o sinal de menos fica no número', () => {
    expect(changedTerm('faz -5 graus', 'faz -6 graus')).toEqual({ term: '-5', replacement: '-6' });
  });

  it('a vírgula posta ou tirada na mesma edição não entra na troca', () => {
    expect(changedTerm('o çape caiu', 'o SAP, caiu')).toEqual({ term: 'çape', replacement: 'SAP' });
    expect(changedTerm('o çape, caiu', 'o SAP caiu')).toEqual({ term: 'çape', replacement: 'SAP' });
    expect(changedTerm('a sa caiu', 'a S.A. caiu')).toEqual({ term: 'sa', replacement: 'S.A.' });
  });

  it('não oferece quando a fala foi quase toda reescrita', () => {
    expect(changedTerm('a b c d e f', 'x y z w k j')).toBeNull();
  });
});

describe('bordas', () => {
  it('minúscula que muda de tamanho e emoji colado não deslocam a troca', () => {
    expect(replaceTerm('İ o çape 😀çape😀', 'çape', 'SAP', false)).toBe('İ o SAP 😀SAP😀');
  });

  it('o mesmo acento escrito de outro jeito não vira oferta de troca', () => {
    expect(changedTerm('um café'.normalize('NFD'), 'um café'.normalize('NFC'))).toBeNull();
  });

  it('oferece a palavra quando a mesma troca foi feita em palavras vizinhas', () => {
    expect(changedTerm('o çape, çape caiu', 'o SAP, SAP caiu')).toEqual({ term: 'çape', replacement: 'SAP' });
    expect(changedTerm('çape çape', 'SAP SAP')).toEqual({ term: 'çape', replacement: 'SAP' });
  });

  it('palavras vizinhas diferentes continuam sendo uma expressão', () => {
    expect(changedTerm('a nota física saiu', 'a guia digital saiu')).toEqual({ term: 'nota física', replacement: 'guia digital' });
  });

  it('tira reticências, hífen e travessão colados na palavra', () => {
    expect(changedTerm('...çape caiu', '...SAP caiu')).toEqual({ term: 'çape', replacement: 'SAP' });
    expect(changedTerm('-çape caiu', '-SAP caiu')).toEqual({ term: 'çape', replacement: 'SAP' });
    expect(changedTerm('o çape— caiu', 'o SAP— caiu')).toEqual({ term: 'çape', replacement: 'SAP' });
  });

  it('oferece quando só o símbolo da palavra mudou', () => {
    expect(changedTerm('usa C# hoje', 'usa C++ hoje')).toEqual({ term: 'C#', replacement: 'C++' });
    // Nas outras falas, um "C#" já certo viraria "C##".
    expect(changedTerm('usa C hoje', 'usa C# hoje')).toBeNull();
    expect(changedTerm('usa C#', 'usa C#.')).toBeNull();
  });

  it('não oferece quando a mesma palavra foi trocada de dois jeitos', () => {
    expect(changedTerm('o sap e o sap', 'o SAP e o ERP')).toBeNull();
    expect(changedTerm('João e Maria', 'Maria e João')).toBeNull();
  });

  it('a oferta com símbolo troca a palavra colada em pontuação, e só ela', () => {
    const swapLike = (before: string, after: string, line: string) => {
      const { term, replacement } = changedTerm(before, after)!;
      return linesToReplace([line], term, replacement, false)[0]?.after;
    };
    expect(swapLike('é c#.', 'é C#.', '(c#), "c#"? ac# c#a')).toBe('(C#), "C#"? ac# c#a');
    expect(swapLike('é (c++)!', 'é (C++)!', 'c++, c++. c+ xc++')).toBe('C++, C++. c+ xc++');
    expect(swapLike('é ".net".', 'é ".NET".', '(.net), .net. asp.net')).toBe('(.NET), .NET. asp.net');
  });
});
