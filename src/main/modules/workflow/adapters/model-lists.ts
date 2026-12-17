import type { ModelOption } from '../../../../shared/contracts';
import { CLI_DEFAULT_MODEL } from '../domain/providers';

/**
 * Guarda a lista de um CLI por `ttlMs`. Abrir o CLI custa segundos, e o composer pergunta a
 * cada troca de provedor. Uma falha não fica guardada: a próxima chamada tenta de novo.
 */
export function cacheFor<T>(ttlMs: number, load: () => Promise<T>, now = Date.now): () => Promise<T> {
  let cached: { at: number; value: Promise<T> } | null = null;
  return () => {
    if (cached && now() - cached.at < ttlMs) return cached.value;
    const value = load();
    const entry = { at: now(), value };
    cached = entry;
    value.catch(() => {
      if (cached === entry) cached = null;
    });
    return value;
  };
}

/** O pedaço do `ModelInfo` do Claude Agent SDK que a gente lê. */
export interface ClaudeModelInfo {
  value: string;
  displayName: string;
  description: string;
  supportedEffortLevels?: string[];
}

/** Os modelos de `supportedModels()`. A linha `default` vira o padrão do CLI, com o modelo que ele resolve. */
export function toClaudeModels(models: readonly ClaudeModelInfo[]): ModelOption[] {
  const fallback = models.find((m) => m.value === 'default');
  const list = models
    .filter((m) => m.value !== 'default')
    .map((m) => ({ id: m.value, label: m.displayName, description: m.description, efforts: m.supportedEffortLevels ?? [] }));
  return [
    {
      ...CLI_DEFAULT_MODEL,
      // "Opus 5.5 · For complex work": o nome do modelo que o padrão resolve basta.
      description: fallback?.description.split(' · ')[0] ?? CLI_DEFAULT_MODEL.description,
      efforts: fallback?.supportedEffortLevels ?? [],
    },
    ...list,
  ];
}

/** Uma linha do `models_cache.json` que o Codex mantém na pasta dele. */
interface CodexCachedModel {
  slug?: unknown;
  display_name?: unknown;
  description?: unknown;
  visibility?: unknown;
  priority?: unknown;
  supported_reasoning_levels?: { effort?: unknown }[];
}

/**
 * Os modelos que o Codex mostra no seletor dele (`visibility: list`), na ordem dele.
 * `configured` é o `model` do config.toml: o padrão do CLI diz qual é.
 */
export function toCodexModels(cacheJson: string, configured: string | null): ModelOption[] {
  const parsed = JSON.parse(cacheJson) as { models?: CodexCachedModel[] };
  const list = (parsed.models ?? [])
    .filter((m) => m.visibility === 'list' && typeof m.slug === 'string')
    .sort((a, b) => Number(a.priority ?? 0) - Number(b.priority ?? 0))
    .map((m) => ({
      id: String(m.slug),
      label: typeof m.display_name === 'string' ? m.display_name : String(m.slug),
      description: typeof m.description === 'string' ? m.description : '',
      efforts: (m.supported_reasoning_levels ?? []).flatMap((l) => (typeof l.effort === 'string' ? [l.effort] : [])),
    }));
  const current = list.find((m) => m.id === configured);
  return [
    {
      ...CLI_DEFAULT_MODEL,
      description: current?.label ?? CLI_DEFAULT_MODEL.description,
      efforts: current?.efforts ?? [],
    },
    ...list,
  ];
}

/** O `model = "..."` do topo do config.toml do Codex, antes da primeira tabela. */
export function codexConfiguredModel(configToml: string): string | null {
  const top = configToml.split(/^\s*\[/m)[0] ?? '';
  return top.match(/^\s*model\s*=\s*"([^"]+)"/m)?.[1] ?? null;
}

/** A saída de `opencode models`: uma linha `provedor/modelo` por modelo. O OpenCode não diz os níveis. */
export function toOpencodeModels(output: string): ModelOption[] {
  const list = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[\w.-]+\/\S+$/.test(line))
    .map((id) => {
      const [provider = '', ...rest] = id.split('/');
      return { id, label: rest.join('/'), description: provider, efforts: [] };
    });
  return [CLI_DEFAULT_MODEL, ...list];
}

/** `provedor/modelo` no formato que a sessão do OpenCode recebe. */
export function toOpencodeModelRef(id: string): { providerID: string; id: string } | null {
  const slash = id.indexOf('/');
  return slash > 0 && slash < id.length - 1 ? { providerID: id.slice(0, slash), id: id.slice(slash + 1) } : null;
}
