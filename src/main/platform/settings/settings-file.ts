import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface AppSettings {
  /** Onde os projetos novos são criados. */
  defaultRoot: string;
  /** Toda pasta-raiz já usada. É por elas que o índice se reconstrói (ADR-0008). */
  knownRoots: string[];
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
    return { ...this.cache, knownRoots: [...this.cache.knownRoots] };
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
      const { defaultRoot, knownRoots } = parsed as Record<string, unknown>;
      return {
        ...(typeof defaultRoot === 'string' && defaultRoot ? { defaultRoot } : {}),
        ...(Array.isArray(knownRoots) ? { knownRoots: knownRoots.filter((r) => typeof r === 'string') } : {}),
      };
    } catch {
      return {};
    }
  }
}
