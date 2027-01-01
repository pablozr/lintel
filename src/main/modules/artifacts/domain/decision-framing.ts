import { z } from 'zod';
import type { ArchitectureDecision } from '../../../../shared/contracts';
import { mentions } from '../../../../shared/mentions';
import { text } from './yaml-source';

/**
 * A decisão em ordem neutra (ADR-0052): a pergunta e os dois lados de cada opção vêm antes da escolha.
 * Os campos são opcionais na leitura porque a arquitetura escrita antes deles continua valendo.
 */
export const OPTION_SIDES = { ganha_se: text('ganha_se').optional(), perde_se: text('perde_se').optional() };
export const FRAMING_FIELDS = {
  pergunta: text('pergunta').regex(/\?$/, 'termine com um ponto de interrogação').optional(),
  escolhida: z
    .object({ opcao: text('opcao'), ganha_se: text('ganha_se'), perde_se: text('perde_se') }, 'precisa ter opcao, ganha_se e perde_se')
    .optional(),
  mudaria_se: text('mudaria_se').optional(),
};
export const FRAMING_NAMES = 'pergunta, escolhida, ganha_se, perde_se e mudaria_se';

interface RawFraming {
  pergunta?: string | undefined;
  escolhida?: { opcao: string; ganha_se: string; perde_se: string } | undefined;
  mudaria_se?: string | undefined;
  alternativas: { opcao: string; ganha_se?: string | undefined; perde_se?: string | undefined }[];
}

/** Ou a decisão traz todos os campos, ou nenhum. */
export function checkFraming(raw: RawFraming, ctx: z.RefinementCtx): void {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const fields: [(string | number)[], unknown][] = [
    [['pergunta'], raw.pergunta],
    [['escolhida'], raw.escolhida],
    [['mudaria_se'], raw.mudaria_se],
    ...raw.alternativas.flatMap((a, i): [(string | number)[], unknown][] => [
      [['alternativas', i, 'ganha_se'], a.ganha_se],
      [['alternativas', i, 'perde_se'], a.perde_se],
    ]),
  ];
  const missing = fields.filter(([, value]) => value === undefined);
  if (missing.length === fields.length) return;
  for (const [path] of missing) report(path, `falta ${path.at(-1)}`);
  const { pergunta, escolhida, alternativas } = raw;
  if (!escolhida) return;

  const options = [escolhida, ...alternativas].map((o) => o.opcao);
  for (const [i, option] of options.entries())
    if (options.slice(0, i).some((other) => byName(other, option) === 0)) report(['alternativas'], `a opção "${option}" aparece duas vezes`);
  if (pergunta && mentions(pergunta, escolhida.opcao) && !alternativas.some((a) => mentions(pergunta, a.opcao)))
    report(['pergunta'], 'cita só a opção escolhida; pergunte sem dizer a resposta');
}

/** As opções saem em ordem alfabética: a posição não diz qual foi a escolhida. */
export function readFraming({ pergunta, escolhida, mudaria_se, alternativas }: RawFraming): ArchitectureDecision['framing'] {
  if (!pergunta || !escolhida || !mudaria_se) return null;
  return {
    question: pergunta,
    options: [escolhida, ...alternativas]
      .map((o) => ({ option: o.opcao, wins: o.ganha_se ?? '', loses: o.perde_se ?? '' }))
      .sort((a, b) => byName(a.option, b.option)),
    chosen: escolhida.opcao,
    changesIf: mudaria_se,
  };
}

function byName(a: string, b: string): number {
  return a.localeCompare(b, 'pt', { numeric: true, sensitivity: 'base' });
}
