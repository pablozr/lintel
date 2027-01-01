import { expect, it } from 'vitest';
import { CLAUDE_TEXT_ONLY } from './claude-agent';
import { isolatedConfig, textOnlyConfig } from './codex-agent';
import { DENY_ALL } from './opencode-agent';

it('a pergunta de texto não dá ferramenta a nenhum provedor (ADR-0053)', () => {
  expect(CLAUDE_TEXT_ONLY).toMatchObject({ tools: [], settingSources: [], strictMcpConfig: true, persistSession: false });
  expect(DENY_ALL).toEqual({ permission: { '*': 'deny' } });
  const { features, ...rest } = textOnlyConfig(['github']);
  const { features: base, ...isolated } = isolatedConfig(['github']);
  expect(rest).toEqual(isolated);
  expect(features).toEqual({ ...(base as object), shell_tool: false, unified_exec: false, view_image: false, multi_agent: false });
});
