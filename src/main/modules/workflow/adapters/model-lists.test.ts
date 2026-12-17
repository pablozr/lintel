import { describe, expect, it } from 'vitest';
import { claudeModelOptions } from './claude-agent';
import { codexModelOptions } from './codex-agent';
import {
  cacheFor,
  codexConfiguredModel,
  toClaudeModels,
  toCodexModels,
  toOpencodeModelRef,
  toOpencodeModels,
} from './model-lists';

describe('listas de modelos', () => {
  it('Claude: a linha default vira o padrão do CLI, com os níveis dela', () => {
    const models = toClaudeModels([
      { value: 'default', displayName: 'Default', description: 'Opus · uso geral', supportedEffortLevels: ['low', 'high'] },
      { value: 'sonnet', displayName: 'Sonnet', description: 'Rápido', supportedEffortLevels: ['low'] },
    ]);
    expect(models).toEqual([
      { id: null, label: 'Padrão', description: 'Opus', efforts: ['low', 'high'] },
      { id: 'sonnet', label: 'Sonnet', description: 'Rápido', efforts: ['low'] },
    ]);
  });

  it('Codex: só os modelos do seletor, na ordem dele, e o padrão diz o do config.toml', () => {
    const cache = JSON.stringify({
      models: [
        { slug: 'b', display_name: 'B', visibility: 'list', priority: 2, supported_reasoning_levels: [{ effort: 'low' }] },
        { slug: 'oculto', visibility: 'hide', priority: 0 },
        { slug: 'a', display_name: 'A', visibility: 'list', priority: 1, supported_reasoning_levels: [{ effort: 'high' }] },
      ],
    });
    const models = toCodexModels(cache, 'b');
    expect(models.map((m) => m.id)).toEqual([null, 'a', 'b']);
    expect(models[0]).toMatchObject({ description: 'B', efforts: ['low'] });
    expect(codexConfiguredModel('model = "gpt-x"\n[tabela]\nmodel = "outro"\n')).toBe('gpt-x');
    expect(codexConfiguredModel('[tabela]\nmodel = "outro"\n')).toBeNull();
  });

  it('OpenCode: uma linha provedor/modelo por modelo', () => {
    const models = toOpencodeModels('aviso qualquer\nopenai/gpt-5.4\nopencode/big-pickle\n');
    expect(models.map((m) => m.id)).toEqual([null, 'openai/gpt-5.4', 'opencode/big-pickle']);
    expect(models[1]).toMatchObject({ label: 'gpt-5.4', description: 'openai', efforts: [] });
    expect(toOpencodeModelRef('venice/a/b')).toEqual({ providerID: 'venice', id: 'a/b' });
    expect(toOpencodeModelRef('semprovedor')).toBeNull();
  });

  it('o padrão não manda nada; nível que o provedor não conhece fica de fora', () => {
    expect(claudeModelOptions({ model: null, effort: null })).toEqual({});
    expect(claudeModelOptions({ model: 'opus', effort: 'max' })).toEqual({ model: 'opus', effort: 'max' });
    expect(claudeModelOptions({ model: 'opus', effort: 'ultra' })).toEqual({ model: 'opus' });
    expect(codexModelOptions({ model: 'gpt-x', effort: 'ultra' })).toEqual({ model: 'gpt-x', modelReasoningEffort: 'ultra' });
    expect(codexModelOptions({ model: null, effort: 'turbo' })).toEqual({});
  });

  it('o cache guarda por um tempo e esquece a falha', async () => {
    let now = 0;
    let calls = 0;
    const load = cacheFor(1000, async () => {
      calls++;
      if (calls === 1) throw new Error('caiu');
      return calls;
    }, () => now);
    await expect(load()).rejects.toThrow('caiu');
    expect(await load()).toBe(2);
    now = 500;
    expect(await load()).toBe(2);
    now = 1600;
    expect(await load()).toBe(3);
  });
});
