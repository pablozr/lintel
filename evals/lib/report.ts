import type { EvalStage } from './checklist';
import type { JudgedItem } from './judge';
import { LIMITS, type CaseSummary, type Failure, type MetricSummary, type RunScore } from './score';

export interface RunResult {
  n: number;
  score: RunScore | null;
  /** Todas as notas do juiz, para calibrá-lo à mão. */
  judged: JudgedItem[];
  erro: string | null;
  segundos: number;
}

export interface CaseResult {
  /** O agente avaliado e o que julgou. */
  agente: string;
  juiz: string;
  caso: string;
  runs: RunResult[];
  summary: CaseSummary;
  /** Avisos do caso, como a ata gerada antes dos requisitos por falta de `ata-ref.md`. */
  notas: string[];
}

export interface ReportInput {
  date: string;
  stage: EvalStage;
  agents: string[];
  model: string | null;
  /** O modelo pedido para o juiz; null para o padrão do CLI. */
  judgeModel: string | null;
  vezes: number;
  /** Casos de reserva: sem falhas nem notas do juiz, só os números. */
  sealed?: boolean;
  cases: CaseResult[];
}

const KIND_LABEL: Record<Failure['kind'], string> = { obrigatorio: 'obrigatório', proibido: 'proibido', pergunta: 'pergunta', fonte: 'fonte' };

export function reportMarkdown(input: ReportInput): string {
  const { stage } = input;
  const lines = [
    `# Eval: ${stage}`,
    '',
    `Gerado por \`npm run eval -- --etapa ${stage} --agente ${input.agents.join(',')} --vezes ${input.vezes}${input.sealed ? ' --reserva' : ''}\` em ${input.date}.`,
    `Modelo: ${input.model ?? 'o padrão do CLI de cada agente'}. O juiz está na tabela (modelo: ${input.judgeModel ?? 'o padrão do CLI'}), numa pasta sem a transcrição nem a conversa da geração.`,
    '',
    '## Resultado',
    '',
    'Cada célula traz a média e o pior das execuções.',
    '',
    `| Agente | Juiz | Caso | Execuções | Cobertura | Invenção | ${stage === 'requisitos' ? 'Perguntas | Formato | ' : ''}Passa |`,
    `|---|---|---|---|---|---|${stage === 'requisitos' ? '---|---|' : ''}---|`,
  ];
  for (const c of input.cases) {
    const ok = c.runs.filter((r) => r.score).length;
    const cells = [
      c.agente,
      c.juiz,
      c.caso,
      ok === input.vezes ? `${ok}` : `${ok} de ${input.vezes}`,
      pair(c.summary.cobertura, pct),
      pair(c.summary.invencoes, count),
      ...(stage === 'requisitos' ? [pair(c.summary.perguntas, pct), pair(c.summary.formato, pct)] : []),
      c.summary.passa && ok === input.vezes ? 'sim' : '**não**',
    ];
    lines.push(`| ${cells.join(' | ')} |`);
  }
  lines.push(
    '',
    `Limites (\`docs/evals/README.md\`): cobertura ≥ ${pct(LIMITS.cobertura)}, invenção = ${LIMITS.invencoes} em toda execução` +
      (stage === 'requisitos' ? `, perguntas ≥ 2 de 3 e formato ${pct(LIMITS.formato)}.` : '.'),
    'Passa quando a média atinge os limites, todas as execuções previstas terminaram sem erro e nenhuma inventou nada.',
  );

  const notes = input.cases.flatMap((c) => c.notas.map((n) => `- ${c.agente} · ${c.caso}: ${n}`));
  if (notes.length) lines.push('', '## Avisos', '', ...notes);

  if (input.sealed) {
    const failed = input.cases.reduce((sum, c) => sum + c.runs.filter((r) => r.erro || r.score?.falhas.length).length, 0);
    const errors = input.cases.reduce((sum, c) => sum + c.runs.filter((r) => r.erro).length, 0);
    lines.push(
      '',
      '## Lacrado',
      '',
      `Casos de reserva: o relatório não traz o que faltou nem as notas do juiz (\`docs/evals/README.md\`, "Sem overfitting"). ${failed} execuções com falha, ${errors} com erro.`,
    );
    return `${lines.join('\n')}\n`;
  }

  lines.push('', '## Falhas');
  let any = false;
  for (const c of input.cases)
    for (const run of c.runs) {
      const failures = run.score?.falhas ?? [];
      if (!run.erro && !failures.length) continue;
      any = true;
      lines.push('', `### ${c.agente} · ${c.caso}, execução ${run.n}`, '');
      if (run.erro) lines.push(`- Erro: ${oneLine(run.erro)}`);
      for (const f of failures) lines.push(failureLine(f));
    }
  if (!any) lines.push('', 'Nenhuma.');

  lines.push('', '## Notas do juiz', '', 'Item a item, para conferir o juiz à mão (passo 3 de "Como garantir que dá para confiar").');
  for (const c of input.cases)
    for (const run of c.runs) {
      if (!run.judged.length) continue;
      lines.push('', `<details><summary>${c.agente} · ${c.caso}, execução ${run.n} (${Math.round(run.segundos)} s)</summary>`, '');
      for (const j of run.judged) lines.push(`- **${j.id}** ${KIND_LABEL[j.kind]}, ${j.veredito}: ${oneLine(j.texto)}${j.trecho ? ` — "${oneLine(j.trecho)}"` : ''}${j.motivo ? ` (${j.motivo})` : ''}`);
      lines.push('', '</details>');
    }
  return `${lines.join('\n')}\n`;
}

function failureLine(f: Failure): string {
  if (f.kind === 'fonte') return `- Fonte inválida: ${oneLine(f.texto)}`;
  const quote = f.trecho ? ` Trecho: "${oneLine(f.trecho)}".` : '';
  const why = f.motivo ? ` ${f.motivo}` : '';
  return `- **${f.id}** (${KIND_LABEL[f.kind]}, ${f.veredito}): ${oneLine(f.texto).replace(/[.]$/, "")}.${quote}${why}`;
}

function pair(metric: MetricSummary | null, format: (n: number) => string): string {
  return metric ? `${format(metric.media)} · ${format(metric.pior)}` : '–';
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

function count(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

function oneLine(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 300 ? `${flat.slice(0, 300)}…` : flat;
}
