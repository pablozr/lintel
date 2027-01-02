// O eval da prova de estresse (ADR-0051, `docs/evals/README.md`): roda a skill `estresse` sobre
// requisitos prontos, confere por código o formato, os IDs e o limite, e pede a um juiz que diga
// quais lacunas do gabarito os cartões acharam e quais cartões não servem.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { ProviderId, StressLens } from '../src/shared/contracts';
import {
  chooseLenses, FsArtifactFiles, loadStress, readRequirements, refreshRequirements, stressRequest,
  type StressCard, type StressReading,
} from '../src/main/modules/artifacts';
import type { AgentPort } from '../src/main/modules/workflow';
import { STRESS_FILES, STRESS_SKILL } from '../src/shared/stress';
import { GitRepo } from '../src/main/platform/git';
import { JUDGE_FILES, jsonEntries, quoteValid } from './lib/judge';
import { runStage, type StageOptions } from './lib/project';
import { runJudge } from './lib/run-judge';
import { repeatCases, requirementsPath, saveReport, withProject, type CaseOptions } from './rodadas';

export interface StressEvalOptions extends CaseOptions {
  /** `<caso>.yaml` com as lacunas. O caso sintético tem ao lado a pasta com a transcrição e os requisitos. */
  answers: string;
  /** Pasta com o `<caso>.yaml` de requisitos dos casos do dataset. */
  requirements: string;
  judgeFor: (agent: ProviderId) => ProviderId;
  judgeModel: string | null;
}

/** A meta aprovada antes da primeira rodada. */
const FOUND_MIN = 0.6;
const USELESS_MAX = 0.2;
const CARDS_MAX = 5;
const CARDS_MAX_WITHOUT_GAPS = 1;

export interface Gap {
  id: string;
  texto: string;
}
interface GapVerdict extends Gap {
  found: boolean;
  card: string | null;
  /** Por que a nota do juiz não valeu, quando não valeu. */
  note: string | null;
}
interface CardVerdict {
  id: string;
  useful: boolean;
  reason: string | null;
  note: string | null;
}
export interface StressVerdicts {
  gaps: GapVerdict[];
  cards: CardVerdict[];
}

/** Os motivos de cartão inútil; os que dizem que os requisitos já tratam disso precisam do trecho. */
const REASONS = new Map([['respondido', true], ['registrado', true], ['fora', true], ['generico', false], ['sem-efeito', false], ['improvavel', false], ['repetido', false]]);

export function stressCases(answers: string): string[] {
  if (!existsSync(answers)) return [];
  return readdirSync(answers).filter((file) => file.endsWith('.yaml')).map((file) => file.slice(0, -'.yaml'.length)).sort();
}

const cardId = (index: number) => `C${index + 1}`;

/** Nota que falta, se repete ou não se sustenta conta contra a skill: lacuna não achada, cartão inútil. */
export function readStressVerdicts(raw: string, gaps: readonly Gap[], cards: readonly StressCard[], requirements: string): StressVerdicts {
  const entries = jsonEntries(raw);
  const answer = (id: string) => {
    const own = entries.filter((entry) => entry['id'] === id);
    return own.length === 1 ? { entry: own[0]!, note: null } : { entry: null, note: own.length ? 'O juiz repetiu a nota.' : 'O juiz não deu nota.' };
  };
  return {
    gaps: gaps.map(({ id, texto }) => {
      const { entry, note } = answer(id);
      const lost = (why: string | null) => ({ id, texto, found: false, card: null, note: why });
      if (!entry) return lost(note);
      if (entry['veredito'] !== 'achada') return lost(entry['veredito'] === 'nao' ? null : 'Nota desconhecida.');
      const index = cards.findIndex((_, i) => cardId(i) === entry['cartao']);
      const card = cards[index];
      if (!card) return lost('O juiz citou um cartão que não existe.');
      if (![card.scenario, ...card.paths.flatMap((p) => [p.condition, p.outcome])].some((text) => quoteValid(entry['trecho'], text))) return lost(`O trecho não está no cartão ${cardId(index)}.`);
      return { id, texto, found: true, card: cardId(index), note: null };
    }),
    cards: cards.map((_, i) => {
      const id = cardId(i);
      const { entry, note } = answer(id);
      if (!entry) return { id, useful: false, reason: null, note };
      if (entry['veredito'] === 'util') return { id, useful: true, reason: null, note: null };
      const reason = String(entry['motivo']);
      const known = entry['veredito'] === 'inutil' && REASONS.has(reason);
      const unsupported = REASONS.get(reason) && !quoteValid(entry['trecho'], requirements);
      return { id, useful: false, reason, note: !known ? 'Nota desconhecida.' : unsupported ? 'Sem trecho válido dos requisitos.' : null };
    }),
  };
}

interface StressRun {
  agent: ProviderId;
  caso: string;
  n: number;
  lenses: StressLens[];
  gaps: Gap[];
  reading: StressReading | null;
  verdicts: StressVerdicts | null;
  error: string | null;
  seconds: number;
}

export async function runStressEval(options: StressEvalOptions, agents: Record<ProviderId, AgentPort>, log: (line: string) => void = console.log) {
  if (!options.cases.length) throw new Error(`Nenhum caso em ${options.answers}. Veja docs/evals/README.md.`);
  const runs = await repeatCases(options, options.cases, async (agent, caso, n) => {
    log(`${agent} · ${caso}: prova de estresse ${n} de ${options.vezes}…`);
    return runCase({ ...options, agent }, agents, caso, n);
  });
  const { report, passed } = stressReport(options, runs);
  return { runs, ...saveReport(options, `${options.date}-estresse`, report, passed, runs.length, options.cases.length) };
}

async function runCase(options: StressEvalOptions & StageOptions, agents: Record<ProviderId, AgentPort>, caso: string, n: number): Promise<StressRun> {
  const started = Date.now();
  const run: StressRun = { agent: options.agent, caso, n, lenses: [], gaps: [], reading: null, verdicts: null, error: null, seconds: 0 };
  const artifacts = { files: new FsArtifactFiles() };
  try {
    run.gaps = (parse(readFileSync(join(options.answers, `${caso}.yaml`), 'utf8')) as { lacunas: Gap[] }).lacunas.map(({ id, texto }) => ({ id, texto }));
    const own = join(options.answers, caso);
    const synthetic = existsSync(own);
    const source = readFileSync(synthetic ? join(own, 'requisitos.yaml') : requirementsPath(options.requirements, options.agent, caso), 'utf8');
    const { requirements } = readRequirements(source);
    if (!requirements) throw new Error('Os requisitos do caso não abrem.');
    run.lenses = chooseLenses(requirements);

    await withProject(options, agents, synthetic ? own : join(options.dataset, caso), 'arquitetura', async (project, workflow, tmp) => {
      mkdirSync(join(project, 'requisitos'), { recursive: true });
      writeFileSync(join(project, 'requisitos', 'requisitos.yaml'), source);
      await refreshRequirements(artifacts, project);
      await new GitRepo(project).commitAll('eval: requisitos');

      // Sem tela, a skill tem `etapas: []` e o app não a roda. Só o eval a libera.
      const { skills } = workflow.deps;
      const unlock = (name: string) => {
        const skill = skills.get(name);
        return skill && name === STRESS_SKILL ? { ...skill, stages: ['requisitos' as const] } : skill;
      };
      workflow.deps.skills = { list: () => skills.list(), get: unlock };
      const calls = await runStage(workflow, options, 'requisitos', stressRequest(run.lenses), STRESS_SKILL);
      // Guardado antes do juiz: se ele falhar, os cartões não se perdem.
      const documents = join(options.reports, `${options.date}-estresse`);
      mkdirSync(documents, { recursive: true });
      if (existsSync(join(project, STRESS_FILES.cards))) copyFileSync(join(project, STRESS_FILES.cards), join(documents, `${options.agent}-${caso}-${n}.yaml`));
      run.reading = await loadStress(artifacts, project);
      if (calls !== 1) throw new Error(`Foram ${calls} chamadas ao agente; o desenho prevê uma.`);
      const { cards, lenses, problems } = run.reading;
      if (!cards) throw new Error(problems.join(' '));
      // A tela mostra as lentes que estão no arquivo. Sem elas, não teria o que dizer com zero cartões.
      if ([...lenses].sort().join() !== [...run.lenses].sort().join()) throw new Error(`O arquivo diz as lentes "${lenses.join(', ')}", e o pedido levou "${run.lenses.join(', ')}".`);

      const raw = cards.length ? await runJudge(agents[options.judgeFor(options.agent)], {
        root: options.root,
        skill: 'juiz-estresse',
        dir: join(tmp, 'juiz'),
        files: {
          'requisitos.yaml': source,
          'lacunas.json': JSON.stringify(run.gaps, null, 2),
          'cartoes.json': JSON.stringify(cards.map((c, i) => ({ id: cardId(i), cenario: c.scenario, alvo: c.target, muda: c.paths.map((p) => ({ se: p.condition, entao: p.outcome })), sugestao: c.suggestion })), null, 2),
        },
        prompt: `Julgue as lacunas de lacunas.json e os cartões de cartoes.json. Escreva o resultado em ${JUDGE_FILES.verdicts}.`,
        model: options.judgeModel,
        signal: options.signal,
      }) : '[]';
      run.verdicts = readStressVerdicts(raw, run.gaps, cards, source);
    });
  } catch (error) {
    run.error = error instanceof Error ? error.message : String(error);
  }
  run.seconds = (Date.now() - started) / 1000;
  return run;
}

function stressReport(options: StressEvalOptions, runs: StressRun[]): { report: string; passed: boolean } {
  const percent = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)}%` : '–');
  const count = (list: StressRun[]) => ({
    gaps: list.reduce((n, r) => n + r.gaps.length, 0),
    found: list.reduce((n, r) => n + (r.verdicts?.gaps.filter((g) => g.found).length ?? 0), 0),
    cards: list.reduce((n, r) => n + (r.reading?.cards?.length ?? 0), 0),
    useless: list.reduce((n, r) => n + (r.verdicts?.cards.filter((c) => !c.useful).length ?? 0), 0),
    unknown: list.reduce((n, r) => n + (r.reading?.unknown.length ?? 0), 0),
  });
  const judges = [...new Set(options.agents.map(options.judgeFor))].join(', ');
  const lines = [
    '# Eval: prova de estresse',
    '',
    `Gerado por \`npm run eval -- --etapa estresse --agente ${options.agents.join(',')} --juiz ${judges} --vezes ${options.vezes}\` em ${options.date}.`,
    `Modelo: ${options.model ?? 'o padrão do CLI de cada agente'}. Juiz: ${judges}, numa sessão nova (${options.judgeModel ?? 'modelo padrão do CLI'}).`,
  ];
  let passed = runs.length > 0;
  for (const agent of options.agents) {
    const own = runs.filter((r) => r.agent === agent);
    lines.push('', `## ${agent}`, '', '| Projeto | Execuções | Lacunas achadas | Cartões | Inúteis | ID inexistente |', '|---|---|---|---|---|---|');
    for (const caso of options.cases) {
      const list = own.filter((r) => r.caso === caso);
      const c = count(list);
      lines.push(`| ${caso} | ${list.length} | ${c.gaps ? `${c.found} (${percent(c.found, c.gaps)})` : '–'} | ${c.cards} | ${c.useless} | ${c.unknown} |`);
    }
    const total = count(own);
    const failures = [
      own.some((r) => r.error) && 'execução com erro',
      total.gaps > 0 && total.found / total.gaps < FOUND_MIN && `menos de ${FOUND_MIN * 100}% das lacunas`,
      total.cards > 0 && total.useless / total.cards > USELESS_MAX && 'mais de 1 em 5 cartões inúteis',
      total.unknown > 0 && 'ID inexistente',
      own.some((r) => (r.reading?.written ?? 0) > CARDS_MAX) && `mais de ${CARDS_MAX} cartões`,
      own.some((r) => !r.gaps.length && (r.reading?.written ?? 0) > CARDS_MAX_WITHOUT_GAPS) && `mais de ${CARDS_MAX_WITHOUT_GAPS} cartão no caso sem lacuna`,
    ].filter((f): f is string => !!f);
    passed &&= own.length > 0 && !failures.length;
    lines.push(
      '',
      `Achou ${total.found} de ${total.gaps} lacunas (${percent(total.found, total.gaps)}; meta: ${FOUND_MIN * 100}% ou mais). ${total.useless} de ${total.cards} cartões inúteis (${percent(total.useless, total.cards)}; meta: ${USELESS_MAX * 100}% ou menos). ${failures.length ? `**Não passa:** ${failures.join('; ')}.` : 'Passa.'}`,
    );
  }
  lines.push('', '## Execução por execução');
  for (const run of runs) {
    lines.push('', `### ${run.agent} · ${run.caso}, execução ${run.n}`, '', `Lentes: ${run.lenses.join(', ') || '–'}. ${Math.round(run.seconds)} s.`, '');
    if (run.error) lines.push(`- Erro: ${run.error.replace(/\s+/g, ' ')}`);
    for (const problem of run.reading?.problems ?? []) lines.push(`- Checagem: ${problem}`);
    for (const g of run.verdicts?.gaps ?? []) lines.push(`- ${g.id} ${g.found ? `achada (${g.card})` : '**não achada**'}: ${g.texto}${g.note ? ` [${g.note}]` : ''}`);
    for (const [i, c] of (run.reading?.cards ?? []).entries()) {
      const v = run.verdicts?.cards[i];
      const grade = !v ? 'sem nota' : v.useful ? 'útil' : `**inútil** (${[v.reason, v.note].filter(Boolean).join('; ')})`;
      lines.push(`- ${cardId(i)} ${grade}, ${c.target}: ${c.scenario} Muda: ${c.paths.map((p) => `se ${p.condition}, ${p.outcome}`).join('; ')}. Sugestão: ${c.suggestion}`);
    }
    if (run.reading?.cards?.length === 0) lines.push('- Nenhum cartão.');
  }
  return { report: `${lines.join('\n')}\n`, passed };
}
