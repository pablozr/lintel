import { describe, expect, it } from 'vitest';
import {
  checkRequirements,
  countReviewFindings,
  isEars,
  readRequirements,
  requirementsMarkdown,
  type MeetingSegments,
} from './requirements';

const MEETINGS: MeetingSegments = new Map([
  [
    '2026-12-10-1400',
    [
      { clock: '00:01', speaker: 'Marina', text: 'O cliente precisa receber um e-mail quando o pedido for confirmado.' },
      { clock: '12:04', speaker: 'Falante 2', text: 'Pedido acima de mil reais passa pelo gerente.' },
    ],
  ],
]);

const YAML = `
projeto: Loja
funcionais:
  - id: RF-01
    texto: Quando o cliente confirmar o pedido, o sistema deve enviar um e-mail de confirmação.
    criterios:
      - Dado um pedido confirmado, quando a confirmação é gravada, então o e-mail sai em até 1 minuto.
    origem: { reuniao: 2026-12-10-1400, t: "00:01", falante: Marina }
regras:
  - id: RN-01
    texto: Pedido acima de R$ 1.000 precisa de aprovação do gerente.
    criterios: [Pedido de R$ 1.001 fica em "aguardando aprovação".]
    origem: { reuniao: 2026-12-10-1400, t: "12:04", falante: Falante 2 }
  - id: RN-02
    texto: O gerente pode aprovar pelo celular.
    criterios: [A aprovação funciona na tela de 360 px.]
    inferido: true
glossario:
  - { termo: Pedido, definicao: Compra confirmada pelo cliente. }
perguntas:
  - { id: PA-01, pergunta: O gerente aprova pelo celular?, sobre: [RN-02] }
`;

function read(source: string) {
  const { requirements, error } = readRequirements(source);
  if (!requirements) throw new Error(error ?? 'sem requisitos');
  return requirements;
}

describe('isEars', () => {
  it('aceita os cinco padrões e recusa texto livre', () => {
    expect(isEars('O sistema deve gravar o pedido.')).toBe(true);
    expect(isEars('Quando o pedido chegar, o sistema deve avisar o gerente.')).toBe(true);
    expect(isEars('Enquanto o caixa estiver fechado, o sistema deve recusar vendas.')).toBe(true);
    expect(isEars('Se o pagamento falhar, então o sistema deve manter o carrinho.')).toBe(true);
    expect(isEars('Onde houver leitor de código, o sistema deve aceitar a leitura.')).toBe(true);
    expect(isEars('O sistema precisa ser fácil de usar.')).toBe(false);
    expect(isEars('Enviar e-mail ao cliente.')).toBe(false);
  });
});

describe('checkRequirements', () => {
  it('preserva a primeira fala no mesmo segundo e lê de novo após correção', () => {
    const req = structuredClone(read(YAML));
    const id = '2026-12-10-1400';
    const segments = [...MEETINGS.get(id)!, { clock: '00:01', speaker: 'Outra', text: 'Segunda fala.' }];
    const meetings = new Map([[id, segments]]);
    for (let i = 10; i < 20; i++) req.rules.push({ ...req.functional[0]!, id: 'RN-' + i });
    expect(checkRequirements(req, meetings)).toEqual([]);
    expect(requirementsMarkdown(req, meetings)).not.toContain('Segunda fala.');
    segments[0] = { clock: '00:01', speaker: 'Marina', text: 'Corrigida.' };
    expect(requirementsMarkdown(req, meetings).match(/Corrigida\./g)).toHaveLength(11);
  });

  it('um yaml certo não tem problema', () => {
    expect(checkRequirements(read(YAML), MEETINGS)).toEqual([]);
  });

  it('aponta EARS, critério, ID, origem inexistente e inferido sem pergunta', () => {
    const problems = checkRequirements(
      read(`
funcionais:
  - id: RF-1
    texto: Enviar e-mail ao cliente.
    origem: { reuniao: 2026-12-10-1400, t: "03:00", falante: Marina }
  - id: RF-02
    texto: O sistema deve gravar o pedido.
    criterios: [O pedido aparece na lista.]
    origem: { reuniao: 2026-12-10-1400, t: "12:04", falante: Marina }
  - id: RF-03
    texto: O sistema deve aceitar Pix.
    criterios: [Um Pix de teste é aceito.]
    inferido: true
  - id: RF-04
    texto: O sistema deve aceitar boleto.
    criterios: [Um boleto de teste é aceito.]
perguntas:
  - { id: PA-01, pergunta: Boleto também?, sobre: [RF-09] }
`),
      MEETINGS,
    );
    const by = (id: string) => problems.filter((p) => p.id === id).map((p) => p.message);
    expect(by('RF-1').join(' ')).toMatch(/fora do padrão RF-01/);
    expect(by('RF-1').join(' ')).toMatch(/EARS/);
    expect(by('RF-1').join(' ')).toMatch(/Sem critério/);
    expect(by('RF-1').join(' ')).toMatch(/03:00/);
    expect(by('RF-02')).toEqual([expect.stringMatching(/a fala é de Falante 2/)]);
    expect(by('RF-03')).toEqual([expect.stringMatching(/nenhuma pergunta/)]);
    expect(by('RF-04')).toEqual([expect.stringMatching(/Sem origem/)]);
    expect(by('PA-01')).toEqual([expect.stringMatching(/RF-09, que não existe/)]);
  });

  it('YAML quebrado vira um erro só', () => {
    expect(readRequirements('funcionais: [').error).toMatch(/não é um YAML válido/);
  });
});

describe('requirementsMarkdown', () => {
  it('escreve os itens com critério, origem em tempo clicável e a fala citada', () => {
    const md = requirementsMarkdown(read(YAML), MEETINGS);
    expect(md).toContain('# Requisitos de Loja');
    expect(md).toContain('### RF-01');
    expect(md).toContain('**Origem:** Marina, reunião 2026-12-10-1400 `00:01`');
    expect(md).toContain('> Marina: "O cliente precisa receber um e-mail quando o pedido for confirmado."');
    expect(md).toContain('**Origem:** inferido, ver as perguntas em aberto.');
    expect(md).toContain('- **PA-01.** O gerente aprova pelo celular? (sobre RN-02)');
    expect(md).toContain('## Requisitos não funcionais\n\nNenhum.');
  });
});

describe('countReviewFindings', () => {
  it('conta os itens da seção Problemas', () => {
    expect(countReviewFindings('# Revisão\n\n## Problemas\n\n- **RF-01** ambíguo\n- **RN-02** sem fonte\n\n## Conferido\n\n- RF-02\n')).toBe(2);
    expect(countReviewFindings('# Revisão\n\n## Problemas\n\n- Nenhum.\n')).toBe(0);
    expect(countReviewFindings('# Revisão\n\nTudo certo.')).toBe(0);
  });
});

it('o mesmo texto não é analisado de novo, um texto diferente sempre é, e ninguém muda o resultado dividido', () => {
  const v1 = 'funcionais: [{ id: RF-01, texto: antes }]';
  const first = readRequirements(v1);
  expect(readRequirements(v1)).toBe(first);
  expect(readRequirements(v1.replace('antes', 'agora')).requirements?.functional[0]?.text).toBe('agora');
  expect(() => first.requirements!.functional.push(first.requirements!.functional[0]!)).toThrow(TypeError);
  expect(() => (first.requirements!.functional[0]!.text = 'x')).toThrow(TypeError);
});
