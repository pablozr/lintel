import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  PROVIDERS,
  STAGES,
  type Appearance,
  type ProviderId,
  type RecordingPrefs,
  type WhisperBenchmark,
  type WorkflowSettings,
} from '../../../shared/contracts';

export interface AppSettings {
  /** Onde os projetos novos são criados. */
  defaultRoot: string;
  /** Toda pasta-raiz já usada. É por elas que o índice se reconstrói (ADR-0008). */
  knownRoots: string[];
  /** Provedor de IA usado quando a etapa não tem um próprio (ADR-0006). */
  defaultProvider: ProviderId;
  stageProviders: WorkflowSettings['stageProviders'];
  /** Aceites do aviso de dados por provedor, com data e versão do texto (ADR-0017). */
  consents: Partial<Record<ProviderId, { acceptedAt: string; version: number }>>;
  /** O último jeito de gravar, para a preparação vir preenchida (ADR-0019). */
  recording: RecordingPrefs;
  /** Tema e materiais, de Configurações → Aparência. */
  appearance: Appearance;
  /** O benchmark do Whisper nesta máquina (ADR-0009). Null até a primeira transcrição. */
  whisper: WhisperBenchmark | null;
  /** Redução de ruído antes da separação de falantes (fase 3b). */
  denoise: boolean;
  /** Avisa quando um programa de chamada começa a usar o microfone (ADR-0045). */
  detectCalls: boolean;
  /** Pergunta o palpite da pessoa enquanto a arquitetura é gerada (ADR-0054). */
  hunches: boolean;
  /** Os projetos que um agente de fora pode ler por MCP (ADR-0044). Só aqui, nunca na pasta do projeto. */
  agentAccess: AgentAccess;
  /** A pasta do repositório ligado a cada projeto nesta máquina, com os aceites (ADR-0049). */
  codeLinks: Record<string, CodeLinkSetting>;
}

export interface CodeLinkSetting {
  path: string;
  consents: AppSettings['consents'];
}

export interface AgentAccess {
  projects: string[];
  /** Quando a pessoa aceitou o aviso de que o texto vai ao provedor do outro agente. */
  acceptedAt: string | null;
}

/** Na dúvida, nada liberado: sem o aceite ou com um formato estranho, a lista sai vazia. */
export function readAgentAccess(value: unknown): AgentAccess {
  const { projects, acceptedAt } = (value ?? {}) as Record<string, unknown>;
  if (typeof acceptedAt !== 'string' || !acceptedAt || !Array.isArray(projects)) return { projects: [], acceptedAt: null };
  return { projects: projects.filter((id): id is string => typeof id === 'string' && id !== ''), acceptedAt };
}

/** Os ids liberados, lidos do disco agora: o servidor MCP é outro processo e não usa o cache do app. */
export function readSharedProjects(file: string): string[] {
  try {
    return readAgentAccess((JSON.parse(readFileSync(file, 'utf8')) as { agentAccess?: unknown }).agentAccess).projects;
  } catch {
    return [];
  }
}

/**
 * Configurações num JSON no userData, fora do SQLite, para sobreviver a um índice apagado.
 * Um arquivo ilegível volta aos padrões em vez de impedir o app de abrir.
 */
export class SettingsFile {
  private cache: AppSettings | null = null;

  constructor(
    private readonly file: string,
    private readonly defaults: AppSettings,
  ) {}

  get(): AppSettings {
    if (!this.cache) this.cache = { ...this.defaults, ...this.readFile() };
    return structuredClone(this.cache);
  }

  update(patch: Partial<AppSettings>): AppSettings {
    const next = { ...this.get(), ...patch };
    mkdirSync(dirname(this.file), { recursive: true });
    // Grava num temporário e renomeia: uma queda no meio não deixa o JSON pela metade.
    writeFileSync(`${this.file}.tmp`, JSON.stringify(next, null, 2));
    renameSync(`${this.file}.tmp`, this.file);
    this.cache = next;
    return this.get();
  }

  private readFile(): Partial<AppSettings> {
    try {
      const parsed: unknown = JSON.parse(readFileSync(this.file, 'utf8'));
      if (!parsed || typeof parsed !== 'object') return {};
      const { defaultRoot, knownRoots, defaultProvider, stageProviders, consents, recording, appearance, whisper, denoise, detectCalls, hunches, agentAccess, codeLinks } = parsed as Partial<
        Record<keyof AppSettings, unknown>
      >;
      return {
        ...(typeof defaultRoot === 'string' && defaultRoot ? { defaultRoot } : {}),
        ...(Array.isArray(knownRoots) ? { knownRoots: knownRoots.filter((r) => typeof r === 'string') } : {}),
        ...(isProvider(defaultProvider) ? { defaultProvider } : {}),
        stageProviders: readStageProviders(stageProviders),
        consents: readConsents(consents),
        ...readRecording(recording),
        ...readAppearance(appearance),
        ...readWhisper(whisper),
        ...(typeof denoise === 'boolean' ? { denoise } : {}),
        ...(typeof detectCalls === 'boolean' ? { detectCalls } : {}),
        ...(typeof hunches === 'boolean' ? { hunches } : {}),
        agentAccess: readAgentAccess(agentAccess),
        codeLinks: readCodeLinks(codeLinks),
      };
    } catch {
      return {};
    }
  }
}

const isProvider = (value: unknown): value is ProviderId => PROVIDERS.some((p) => p.id === value);
const asObject = (value: unknown) => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

function readStageProviders(value: unknown): AppSettings['stageProviders'] {
  const raw = asObject(value);
  const result: AppSettings['stageProviders'] = {};
  for (const { id } of STAGES) {
    const provider = raw[id];
    if (isProvider(provider)) result[id] = provider;
  }
  return result;
}

function readConsents(value: unknown): AppSettings['consents'] {
  const raw = asObject(value);
  const result: AppSettings['consents'] = {};
  for (const { id } of PROVIDERS) {
    const { acceptedAt, version } = asObject(raw[id]);
    if (typeof acceptedAt === 'string' && typeof version === 'number') result[id] = { acceptedAt, version };
  }
  return result;
}

function readCodeLinks(value: unknown): AppSettings['codeLinks'] {
  const entries = Object.entries(asObject(value)).flatMap(([id, raw]) => {
    const { path, consents } = asObject(raw);
    return typeof path === 'string' && path ? [[id, { path, consents: readConsents(consents) }] as const] : [];
  });
  return Object.fromEntries(entries);
}

function readRecording(value: unknown): Partial<Pick<AppSettings, 'recording'>> {
  const { mode, micId, headphones } = asObject(value);
  if (mode !== 'online' && mode !== 'presencial' && mode !== 'hibrida') return {};
  return { recording: { mode, micId: typeof micId === 'string' ? micId : null, headphones: headphones === true } };
}

function readWhisper(value: unknown): Partial<Pick<AppSettings, 'whisper'>> {
  const { model, live, rtf, measuredAt } = asObject(value);
  if (typeof model !== 'string' || typeof measuredAt !== 'string') return {};
  const measured = Object.fromEntries(Object.entries(asObject(rtf)).filter(([, v]) => typeof v === 'number')) as Record<string, number>;
  return { whisper: { model, live: live === true, rtf: measured, measuredAt } };
}

export function readAppearance(value: unknown): Partial<Pick<AppSettings, 'appearance'>> {
  const { theme, materials } = asObject(value);
  if (theme !== 'sistema' && theme !== 'claro' && theme !== 'escuro') return {};
  return { appearance: { theme, materials: materials !== false } };
}
