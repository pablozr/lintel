// API pública do módulo mcp. Outros módulos importam só daqui (ADR-0004).
export { openAppData } from './adapters/app-data-session';
export { claudeCommand } from './domain/command';
export { createMcpServer } from './mcp.server';
