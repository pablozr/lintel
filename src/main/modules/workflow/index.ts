// API pública do módulo workflow. Outros módulos importam só daqui (ADR-0004).
export { ClaudeAgent } from './adapters/claude-agent';
export { CodexAgent } from './adapters/codex-agent';
export { GitWorkspace } from './adapters/git-workspace';
export { OpencodeAgent } from './adapters/opencode-agent';
export { SkillFiles } from './adapters/skill-files';
export { SqliteChatStore } from './adapters/sqlite-chat-store';
export type { ConsentRecord, RunCheckpoint, WorkflowDeps, WorkflowPrefs } from './ports';
export { runAgent } from './usecases/run-agent';
export { registerWorkflowIpc } from './workflow.ipc';

/** O tipo do job de uma execução na fila (ADR-0021). */
export const AGENT_JOB = 'agente:rodar';
