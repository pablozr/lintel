// API pública do módulo workflow. Outros módulos importam só daqui (ADR-0004).
export { ClaudeAgent } from './adapters/claude-agent';
export { CodexAgent } from './adapters/codex-agent';
export { GitCodeSource } from './adapters/git-code-source';
export { TempCodeWorkspace } from './adapters/temp-code-workspace';
export { registerCodeIpc } from './code.ipc';
export { registerHunchIpc } from './hunch.ipc';
export { GitRedactedCopy } from './adapters/git-redacted-copy';
export { GitWorkspace } from './adapters/git-workspace';
export { OpencodeAgent } from './adapters/opencode-agent';
export { SkillFiles } from './adapters/skill-files';
export { SqliteChatStore } from './adapters/sqlite-chat-store';
export { SqliteHunchStore } from './adapters/sqlite-hunch-store';
export { SqliteRedactionStore } from './adapters/sqlite-redaction-store';
export type { AgentPort, ConsentRecord, RunCheckpoint, WorkflowDeps, WorkflowPrefs } from './ports';
export { Redactor, type RedactionEntry } from './domain/redaction';
export { runAgent } from './usecases/run-agent';
export { sendMessage } from './usecases/send-message';
export { registerWorkflowIpc } from './workflow.ipc';

/** O tipo do job de uma execução na fila (ADR-0021). */
export const AGENT_JOB = 'agente:rodar';
export { FakeAgent } from './adapters/fake-agent';
