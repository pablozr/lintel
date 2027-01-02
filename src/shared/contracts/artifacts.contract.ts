import type { Diagram } from '../diagram';
import type { DiagramPositions } from '../diagram-positions';
import type { StageApproval, StageId } from './projects.contract';

export const artifactsChannels = {
  exportPdf: 'artifacts:export-pdf',
  architecture: 'artifacts:architecture',
  saveConstitution: 'artifacts:save-constitution',
  exportDiagram: 'artifacts:export-diagram',
  roadmap: 'artifacts:roadmap',
  exportPackage: 'artifacts:export-package',
  glossaryTerms: 'artifacts:glossary-terms',
  coverage: 'artifacts:coverage',
  decideCoverage: 'artifacts:decide-coverage',
  agenda: 'artifacts:agenda',
  buildAgenda: 'artifacts:build-agenda',
  markAgendaItem: 'artifacts:mark-agenda-item',
  exportAgendaPdf: 'artifacts:export-agenda-pdf',
  requirementsChange: 'artifacts:requirements-change',
  exportRequirementsChange: 'artifacts:export-requirements-change',
  withdrawChange: 'artifacts:withdraw-change',
  startIssueExport: 'artifacts:start-issue-export',
  planIssueExport: 'artifacts:plan-issue-export',
  exportIssues: 'artifacts:export-issues',
  saveDiagramPositions: 'artifacts:save-diagram-positions',
  pdfTemplate: 'artifacts:pdf-template',
  chooseLogo: 'artifacts:choose-logo',
  savePdfTemplate: 'artifacts:save-pdf-template',
  resetPdfTemplate: 'artifacts:reset-pdf-template',
} as const;

/** O modelo de documento da empresa, para o PDF de requisitos (ADR-0041). */
export interface PdfTemplate {
  company: string;
  /** `#rrggbb`, ou vazio. */
  color: string;
  footer: string;
  cover: boolean;
  /** O nome do arquivo em `modelo/`, ou null. */
  logo: string | null;
  /** Na ordem em que aparecem; o que não está aqui vem depois, na ordem do documento. */
  sections: { title: string; name: string; hidden: boolean }[];
}

export interface PdfTemplateView {
  template: PdfTemplate;
  /** Os títulos das seções do `requisitos.md` de agora. */
  documentSections: string[];
  /** O logotipo salvo, como data URI. */
  logo: string | null;
  /** Há um modelo salvo no projeto. */
  saved: boolean;
  problem: string | null;
  /** O `documento.yaml` não pôde ser lido: salvar apagaria o que foi escrito à mão. */
  locked: boolean;
}

/** Uma regra da constituição: vale para todas as decisões do arquiteto (fase 5). */
export interface ConstitutionRule {
  /** `C-01`. Vazio numa regra nova: o app dá o número ao gravar. */
  id: string;
  text: string;
  /** Tecnologias que nenhuma decisão pode usar por causa desta regra. */
  forbids: string[];
}

export interface ArchitectureDecision {
  /** `D-01`. */
  id: string;
  title: string;
  decision: string;
  reason: string;
  /** Os IDs de requisito que ela atende (ADR-0016). */
  requirements: string[];
  /** Os nós do diagrama em que ela aparece. */
  nodes: string[];
  alternatives: { option: string; rejected: string }[];
  tradeoffs: string[];
  sources: { title: string; url: string }[];
  /** O que a pessoa lê antes de ver a escolha (ADR-0052). Nulo na arquitetura escrita antes desses campos. */
  framing: {
    question: string;
    /** Todas as opções, a escolhida também, numa ordem que não depende dela. */
    options: { option: string; wins: string; loses: string }[];
    chosen: string;
    changesIf: string;
  } | null;
}

export interface Architecture {
  decisions: ArchitectureDecision[];
  /** O papel de cada nó e os requisitos que ele cobre. */
  components: { node: string; role: string; requirements: string[] }[];
  chokepoints: { node: string; risk: string; mitigation: string; decisions: string[] }[];
  /** Como a arquitetura respeita cada regra da constituição. */
  compliance: { rule: string; how: string }[];
  /** Restrições ditas nas reuniões que o arquiteto propõe virar regra. */
  suggestions: { text: string; forbids: string[]; origin: string }[];
}

/** O que a etapa de arquitetura mostra. */
export interface ArchitectureView {
  /** Null enquanto não há diagrama; com erro de sintaxe, vem o que deu para ler. */
  diagram: Diagram | null;
  architecture: Architecture | null;
  constitution: ConstitutionRule[];
  /** Sugestões que ainda não estão na constituição. */
  suggestions: Architecture['suggestions'];
  problems: string[];
  /** O texto de cada requisito, para mostrar ao lado do ID. */
  requirements: { id: string; text: string }[];
  /** Onde a pessoa pôs as caixas (ADR-0042). */
  positions: DiagramPositions;
  /** Por que as posições guardadas não foram lidas, ou null. */
  positionsProblem: string | null;
  /** Há uma execução do agente no projeto: as caixas não se movem. */
  agentActive: boolean;
}

export type DiagramFormat = 'svg' | 'png' | 'pdf';

/** `rapido`: projeto pequeno, uma fase e poucas ADRs. `completo`: uma ADR por decisão e quantas fases precisar. */
export type RoadmapMode = 'rapido' | 'completo';

export type AdrState = 'proposta' | 'aceita' | 'substituida';

/** Uma ADR do projeto, com a trilha até a fala da reunião que a originou (ADR-0016). */
export interface ProjectAdr {
  /** `0001`. */
  number: string;
  title: string;
  state: AdrState;
  /** O número da ADR que tomou o lugar desta. */
  replacedBy: string | null;
  /** Os IDs de decisão da arquitetura: `D-01`. */
  decisions: string[];
  context: string;
  decision: string;
  alternatives: { option: string; rejected: string }[];
  consequences: string[];
  /** O que a CI do projeto reprova quando a ADR está aceita (ADR-0047). `forbidden` é pasta (termina em `/`) ou pacote. */
  rules: { from: string; forbidden: string; reason: string }[];
  /** O documento gerado, como nos documentos da etapa: `adr/0001-usar-postgresql.md`. */
  path: string;
  origins: AdrOrigin[];
}

/** Um requisito que a ADR atende e a fala de onde ele saiu. Sem fala, o requisito é inferido. */
export interface AdrOrigin {
  requirement: string;
  text: string;
  speech: { meeting: string; time: string; speaker: string; quote: string } | null;
}

export interface RoadmapTask {
  /** `T-01`. */
  id: string;
  task: string;
  dependsOn: string[];
}

export interface RoadmapPhase {
  number: number;
  name: string;
  path: string;
  dependsOn: number[];
  adrs: string[];
  requirements: string[];
  goal: string;
  /** As tarefas em ondas: as de uma onda podem andar em paralelo. */
  waves: RoadmapTask[][];
  outside: string[];
  deliverables: string[];
  done: { criterion: string; check: string }[];
  notes: string[];
}

/** O que a etapa de roadmap mostra. */
export interface RoadmapView {
  /** O modo dos arquivos; null enquanto não há nenhum. */
  mode: RoadmapMode | null;
  /** O modo que o tamanho do projeto pede; null sem requisitos ou sem arquitetura. */
  suggestion: { mode: RoadmapMode; requirements: number; decisions: number } | null;
  summary: string;
  adrs: ProjectAdr[];
  phases: RoadmapPhase[];
  problems: string[];
  /** O que não é erro, mas a pessoa precisa saber: uma ADR sem nenhuma fala por trás. */
  warnings: string[];
}

/** O que a pessoa decide sobre uma fala sem requisito: virar um, ou ficar de fora. */
export type CoverageDecision = 'criar' | 'nao';

/** Uma fala com um pedido que nenhum requisito nem pergunta em aberto atende. */
export interface CoverageGap {
  meeting: string;
  /** O começo da fala, como `12:04`. */
  time: string;
  speaker: string;
  quote: string;
  /** O que falta, em uma frase do agente. */
  request: string;
}

/** O caminho de volta, da fala ao requisito (ADR-0036). */
export interface CoverageView {
  /** Há requisitos e transcrição para comparar. */
  ready: boolean;
  /** O agente já procurou alguma vez. */
  searched: boolean;
  /** `asked`: a pessoa pediu o requisito, e ele ainda não apareceu. */
  gaps: (CoverageGap & { asked: boolean })[];
  dismissed: CoverageGap[];
  problems: string[];
}

export type StressLens = 'privacidade' | 'falha' | 'dinheiro' | 'pre-mortem';

/** Um caminho de uma situação: se for assim, o projeto fica deste jeito. */
export interface StressPath {
  condition: string;
  outcome: string;
}

/** `path` é a posição em `paths`, a partir de zero. */
export type StressAnswer = { kind: 'caminho'; path: number } | { kind: 'propria'; text: string } | { kind: 'reuniao' } | { kind: 'descartar' };

export interface StressSituation {
  /** Sai do conteúdo: a situação reescrita por outra prova tem outra chave. */
  key: string;
  scenario: string;
  /** ID de um requisito, ou `projeto`. */
  target: string;
  /** O texto de agora ou, se ele saiu, o de quando a pessoa respondeu. Null se o alvo é o projeto. */
  requirement: string | null;
  /** Mudou ou saiu depois da resposta: ela não vai aos requisitos até a pessoa responder de novo. */
  requirementState: 'igual' | 'mudou' | 'retirado';
  paths: StressPath[];
  suggestion: string;
  answer: StressAnswer | null;
  /** Já está nos requisitos: dali em diante, muda pelo chat da etapa. */
  taken: boolean;
  /** Falso: a resposta é de uma prova anterior. */
  current: boolean;
}

/** A prova de estresse com o que a pessoa respondeu (ADR-0055). */
export interface StressView {
  /** Já houve uma prova. */
  searched: boolean;
  /** O que a prova olhou, para dizer mesmo sem nenhum cartão. Vazia se o agente não disse. */
  lenses: StressLens[];
  situations: StressSituation[];
  /** Só as da prova atual. */
  decided: number;
  total: number;
  /** O estado que a tela mostra. Volta junto com a resposta, que é recusada se os arquivos mudaram. */
  revision: string;
  problems: string[];
}

export type AgendaKind = 'pergunta' | 'pendencia' | 'fala';

/** `time` null: o item é desta reunião, mas sem fala apontada. */
export interface AgendaOrigin {
  meeting: string;
  time: string | null;
  speaker: string | null;
}

export interface AgendaItemView {
  kind: AgendaKind;
  key: string;
  text: string;
  origin: AgendaOrigin | null;
  /** `desconhecido`: o arquivo que diria a situação não pôde ser lido. */
  status: 'aberto' | 'respondido' | 'resolvido' | 'desconhecido';
  /** A pessoa marcou à mão. */
  manual: boolean;
}

/** A pauta da próxima reunião (ADR-0043). */
export interface AgendaView {
  /** Null se ninguém montou, ou com o arquivo quebrado. */
  built: { date: string; lastMeeting: string | null } | null;
  /** O pauta.yaml está com erro: o app não grava por cima. */
  broken: boolean;
  /** A reunião mais nova que a pauta, se chegou uma: só então a situação é calculada. */
  newMeeting: string | null;
  items: AgendaItemView[];
  /** Quantos itens ficaram de fora da página. */
  left: number;
  problems: string[];
  /** A pauta para copiar, só com o que está em aberto. */
  markdown: string | null;
}

/** Uma fala da reunião, com o que foi dito. */
export interface SpeechQuote {
  meeting: string;
  /** O começo da fala, como `12:04`. */
  time: string;
  speaker: string;
  /** Vazio se a fala não está mais na transcrição. */
  quote: string;
}

/** Um requisito como estava, ou como ficou. */
export interface RequirementSnapshot {
  text: string;
  criteria: string[];
  speech: SpeechQuote | null;
}

/** Um item que entrou, mudou ou saiu desde a última versão aprovada. */
export interface RequirementChange {
  id: string;
  /** Null quando o item entrou agora. */
  before: RequirementSnapshot | null;
  /** Null quando o item saiu. */
  after: RequirementSnapshot | null;
  /** Por que o item saiu. */
  reason: string;
  /** A fala que motivou a mudança; null se nenhuma fala nova a explica. */
  speech: SpeechQuote | null;
}

/** A mudança que espera a aprovação do cliente (ADR-0037). */
export interface RequirementsChangeView {
  /** A versão vigente, com que a mudança é comparada. Null enquanto nada foi aprovado. */
  approved: StageApproval | null;
  items: RequirementChange[];
  /** O que mudou no glossário e nas perguntas em aberto, uma frase cada. */
  others: string[];
  /** Por que não deu para comparar. */
  problem: string | null;
}

/** `fechada`: o time fechou a issue e o roadmap dela mudou depois; o app não mexe. */
export type IssueAction = 'criar' | 'atualizar' | 'igual' | 'fechada';

/** Uma fase ou tarefa na lista do que vai para o GitHub. */
export interface IssueView {
  key: string;
  title: string;
  action: IssueAction;
  /** É tarefa de uma fase, e não a fase. */
  task: boolean;
  url: string | null;
}

export interface IssueExportStart {
  /** A aprovação da versão que vai; sem ela não há o que exportar. */
  approved: StageApproval | null;
  /** `dono/nome` da última exportação. */
  repository: string | null;
}

export interface IssueExportPlan {
  repository: { name: string; url: string; public: boolean };
  /** O número da aprovação comparada. */
  version: number;
  items: IssueView[];
  /** Issues abertas do que saiu do roadmap. */
  gone: IssueView[];
}

export interface IssueExportResult {
  created: number;
  updated: number;
  /** A página de issues do repositório. */
  url: string;
}

export interface ArtifactsApi {
  /**
   * Exporta um documento da etapa (caminho relativo à pasta dela) como PDF formal, no arquivo que
   * o usuário escolher. Devolve onde gravou, ou null se ele cancelou.
   */
  exportPdf(projectId: string, stage: StageId, path: string): Promise<string | null>;
  /** O diagrama, as decisões, a constituição e o que a checagem acha deles. */
  architecture(projectId: string): Promise<ArchitectureView>;
  /** Grava `diagrama/posicoes.json`; com `commit`, num commit só dele. Recusa com o agente trabalhando. */
  saveDiagramPositions(projectId: string, positions: DiagramPositions, commit: boolean): Promise<void>;
  /** Grava `projeto/constituicao.md`, com um commit, e devolve as regras numeradas. */
  saveConstitution(projectId: string, rules: ConstitutionRule[]): Promise<ConstitutionRule[]>;
  /**
   * Grava o diagrama que a tela desenhou (ADR-0012) no arquivo que o usuário escolher: o texto do
   * SVG, para `svg` e `pdf`, ou os bytes da imagem, para `png`. `view` é o nome da vista que está na
   * tela (ADR-0048), vazio no diagrama inteiro. Null se ele cancelou.
   */
  exportDiagram(projectId: string, format: DiagramFormat, data: string | Uint8Array, view?: string): Promise<string | null>;
  /** As fases, as ADRs e o que a checagem acha delas. */
  roadmap(projectId: string): Promise<RoadmapView>;
  /**
   * Grava o pacote para os devs (zip com requisitos, diagrama, roadmap, ADRs e AGENTS.md) no arquivo
   * que o usuário escolher. `png` é o diagrama que a tela desenhou. Null se ele cancelou.
   */
  exportPackage(projectId: string, png: Uint8Array): Promise<string | null>;
  /** Os termos do glossário dos requisitos; vazio se ainda não há requisitos. */
  glossaryTerms(projectId: string): Promise<string[]>;
  /** As falas com um pedido que nenhum requisito atende, e o que já foi decidido sobre elas. */
  coverage(projectId: string): Promise<CoverageView>;
  /** Grava a decisão sobre estas falas, com um commit; `null` desfaz. Devolve a lista nova. */
  decideCoverage(projectId: string, speeches: { meeting: string; time: string }[], decision: CoverageDecision | null): Promise<CoverageView>;
  agenda(projectId: string): Promise<AgendaView>;
  /** Monta (ou remonta) a pauta e grava em projeto/pauta.yaml, com um commit. */
  buildAgenda(projectId: string): Promise<AgendaView>;
  /** Marca ou desmarca um item à mão. */
  markAgendaItem(projectId: string, key: string, done: boolean): Promise<AgendaView>;
  /** Exporta a pauta em PDF, só com o que está em aberto. Devolve onde gravou, ou null se a pessoa cancelou. */
  exportAgendaPdf(projectId: string): Promise<string | null>;
  /** O que mudou nos requisitos desde a última versão aprovada. */
  requirementsChange(projectId: string): Promise<RequirementsChangeView>;
  /** Exporta um PDF só com a mudança. Devolve onde gravou, ou null se a pessoa cancelou. */
  exportRequirementsChange(projectId: string): Promise<string | null>;
  /** Devolve este item à versão aprovada, com um commit, e mostra o que resta da mudança. */
  withdrawChange(projectId: string, itemId: string): Promise<RequirementsChangeView>;
  /** A versão aprovada do roadmap e o repositório da última vez; não fala com o GitHub. */
  startIssueExport(projectId: string): Promise<IssueExportStart>;
  /** Compara o roadmap aprovado com as issues do repositório, sem mudar nada lá (ADR-0038). */
  planIssueExport(projectId: string, repository: string): Promise<IssueExportPlan>;
  /** Cria e atualiza as issues; recusa se a versão aprovada não é mais a da lista. */
  exportIssues(projectId: string, repository: string, version: number): Promise<IssueExportResult>;
  pdfTemplate(projectId: string): Promise<PdfTemplateView>;
  /** Abre o seletor e devolve a imagem escolhida como data URI, ou null se a pessoa cancelou. */
  chooseLogo(): Promise<string | null>;
  /** Grava `modelo/`, com um commit. `newLogo` é o que `chooseLogo` devolveu. */
  savePdfTemplate(projectId: string, template: PdfTemplate, newLogo: string | null): Promise<void>;
  /** Apaga o modelo do app, com um commit: o PDF volta ao padrão. */
  resetPdfTemplate(projectId: string): Promise<void>;
}
